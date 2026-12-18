//! Builds `index.html` from `data/commands.toml` and `templates/page.html`.
//!
//!     cargo run --release            # build index.html
//!     cargo run --release -- --check # fail if index.html is out of date (CI)

use serde::Deserialize;
use std::collections::{BTreeMap, HashSet};
use std::fmt::Write as _;
use std::{env, fs, process};

const DATA: &str = "data/commands.toml";
const TEMPLATE: &str = "templates/page.html";
const OUTPUT: &str = "index.html";
const REPO: &str = "https://github.com/sujanchhetri/linux-command-trainer";

/// Hosts a `docs` link may point at: the Linux man-pages project and Debian's man page archive.
const DOC_HOSTS: [&str; 2] = ["man7.org", "manpages.debian.org"];
const DANGERS: [&str; 3] = ["safe", "careful", "destructive"];
const SAMPLES: [&str; 2] = ["sandbox", "man"];

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct File {
    scenario: Vec<Scenario>,
    command: Vec<Command>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Scenario {
    id: String,
    title: String,
    glyph: String,
    blurb: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Flag {
    f: String,
    d: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Command {
    id: String,
    scenario: String,
    name: String,
    summary: String,
    /// Finishes the quiz question "Which command …?"
    task: String,
    example: String,
    #[serde(default)]
    answers: Vec<String>,
    sample: String,
    output: String,
    flags: Vec<Flag>,
    danger: String,
    warning: Option<String>,
    docs: String,
}

fn esc(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            // Keeps data such as `-exec ls {} +` from ever looking like a template slot.
            '{' => out.push_str("&#123;"),
            '}' => out.push_str("&#125;"),
            _ => out.push(ch),
        }
    }
    out
}

/// JSON string literal, safe to embed inside a <script> element.
fn js(s: &str) -> String {
    let mut out = String::from("\"");
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => {}
            '\t' => out.push_str("\\t"),
            '<' => out.push_str("\\u003c"),
            '>' => out.push_str("\\u003e"),
            '&' => out.push_str("\\u0026"),
            '{' => out.push_str("\\u007b"),
            '}' => out.push_str("\\u007d"),
            c if (c as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
    out
}

fn is_slug(s: &str) -> bool {
    !s.is_empty()
        && s.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && !s.starts_with('-')
        && !s.ends_with('-')
}

fn host_of(u: &str) -> &str {
    u.trim_start_matches("https://").split('/').next().unwrap_or("")
}

/// First program word of an example, skipping `sudo` and trailing `;`.
fn program(example: &str) -> &str {
    let mut words = example.split_whitespace();
    let mut w = words.next().unwrap_or("");
    if w == "sudo" {
        w = words.next().unwrap_or("");
    }
    w.trim_end_matches(';')
}

/// man7.org pages live at /linux/man-pages/manN/NAME.N[x].html; check the section agrees.
fn man7_ok(u: &str) -> bool {
    let Some(rest) = u.strip_prefix("https://man7.org/linux/man-pages/man") else { return false };
    let Some((sec, file)) = rest.split_once('/') else { return false };
    let Some(stem) = file.strip_suffix(".html") else { return false };
    let Some((name, fsec)) = stem.rsplit_once('.') else { return false };
    !name.is_empty() && !sec.is_empty() && fsec.starts_with(sec)
}

fn validate(f: &File) -> Result<(), String> {
    let mut errors: Vec<String> = Vec::new();
    let mut sids = HashSet::new();
    for s in &f.scenario {
        if !is_slug(&s.id) {
            errors.push(format!("scenario id {:?} must use lowercase letters, digits and '-'", s.id));
        }
        if !sids.insert(s.id.as_str()) {
            errors.push(format!("scenario id {:?} is used twice", s.id));
        }
        for (k, v) in [("title", &s.title), ("glyph", &s.glyph), ("blurb", &s.blurb)] {
            if v.trim().is_empty() {
                errors.push(format!("scenario {}: {k} is empty", s.id));
            }
        }
    }
    let mut ids = HashSet::new();
    let mut tasks = HashSet::new();
    for c in &f.command {
        let who = if c.id.is_empty() { "(missing id)" } else { c.id.as_str() };
        if !is_slug(&c.id) {
            errors.push(format!("command id {:?} must use lowercase letters, digits and '-' (it becomes the #c-{} link)", c.id, c.id));
        }
        if !ids.insert(c.id.as_str()) {
            errors.push(format!("command id {:?} is used twice; ids must be unique", c.id));
        }
        if !sids.contains(c.scenario.as_str()) {
            let known: Vec<&str> = f.scenario.iter().map(|s| s.id.as_str()).collect();
            errors.push(format!("{who}: unknown scenario {:?}; use one of {}", c.scenario, known.join(", ")));
        }
        for (k, v) in [("name", &c.name), ("summary", &c.summary), ("task", &c.task), ("example", &c.example), ("output", &c.output)] {
            if v.trim().is_empty() {
                errors.push(format!("{who}: {k} is empty"));
            }
        }
        if !c.summary.trim_end().ends_with(['.', '?', '!', '\'']) {
            errors.push(format!("{who}: summary should be a full sentence ending in punctuation"));
        }
        if c.task.ends_with('?') || c.task.starts_with(char::is_uppercase) {
            errors.push(format!("{who}: task finishes \"Which command …?\", so start it lowercase and leave off the '?'"));
        }
        if !tasks.insert(c.task.to_lowercase()) {
            errors.push(format!("{who}: task {:?} is shared with another command, which would make the quiz ambiguous", c.task));
        }
        let first_name = c.name.split_whitespace().next().unwrap_or("");
        let starts = program(&c.example) == first_name || c.example.split_whitespace().next() == Some(first_name);
        if !starts {
            errors.push(format!("{who}: example {:?} should start with the command {:?} (optionally after sudo)", c.example, first_name));
        }
        if !DANGERS.contains(&c.danger.as_str()) {
            errors.push(format!("{who}: danger {:?} must be one of {}", c.danger, DANGERS.join(", ")));
        }
        match (c.danger.as_str(), c.warning.as_deref().map(str::trim)) {
            ("careful" | "destructive", None | Some("")) => {
                errors.push(format!("{who}: danger is {:?}, so add a `warning` saying what can go wrong", c.danger))
            }
            ("safe", Some(_)) => errors.push(format!("{who}: has a warning but danger is \"safe\"; raise it to careful or drop the warning")),
            _ => {}
        }
        if !SAMPLES.contains(&c.sample.as_str()) {
            errors.push(format!("{who}: sample {:?} must be \"sandbox\" (ran it) or \"man\" (format from the man page)", c.sample));
        }
        if !c.docs.starts_with("https://") || c.docs.contains(char::is_whitespace) {
            errors.push(format!("{who}: docs {:?} must be an https:// link", c.docs));
        } else if !DOC_HOSTS.contains(&host_of(&c.docs)) {
            errors.push(format!("{who}: docs must link to {} (got {})", DOC_HOSTS.join(" or "), host_of(&c.docs)));
        } else if host_of(&c.docs) == "man7.org" && !man7_ok(&c.docs) {
            errors.push(format!("{who}: man7 link {:?} should look like https://man7.org/linux/man-pages/man1/df.1.html", c.docs));
        }
        for fl in &c.flags {
            if fl.f.trim().is_empty() || fl.d.trim().is_empty() {
                errors.push(format!("{who}: every flag needs both `f` and `d`"));
            }
        }
        for a in &c.answers {
            if a.trim().is_empty() {
                errors.push(format!("{who}: empty string in answers"));
            }
        }
    }
    for s in &f.scenario {
        let n = f.command.iter().filter(|c| c.scenario == s.id).count();
        if n < 3 {
            errors.push(format!("scenario {:?} has {n} commands; it needs at least 3 for the quiz", s.id));
        }
    }
    if errors.is_empty() {
        Ok(())
    } else {
        Err(errors.join("\n  • "))
    }
}

fn danger_label(d: &str) -> &'static str {
    match d {
        "destructive" => "destructive",
        "careful" => "careful",
        _ => "safe",
    }
}

fn card(c: &Command, i: usize) -> String {
    let mut flags = String::new();
    for fl in &c.flags {
        let _ = write!(flags, "<div><dt><code>{}</code></dt><dd>{}</dd></div>", esc(&fl.f), esc(&fl.d));
    }
    let flags = if flags.is_empty() {
        "<p class=\"noflags\">No options you'll need day to day.</p>".to_string()
    } else {
        format!("<dl class=\"flags\">{flags}</dl>")
    };
    let warn = c
        .warning
        .as_deref()
        .map(|w| format!("<p class=\"warn w-{d}\"><b>{lbl}</b> {w}</p>", d = esc(&c.danger), lbl = if c.danger == "destructive" { "⚠ Destructive." } else { "Careful." }, w = esc(w)))
        .unwrap_or_default();
    let src = if c.sample == "sandbox" {
        "Real output: run in an Ubuntu 24.04 sandbox on 18 Dec 2026 (sandbox-only lines trimmed, paths shortened)."
    } else {
        "Illustrative output following the format in the man page. This one can't run in the build sandbox."
    };
    let search = format!("{} {} {} {} {}", c.name, c.example, c.summary, c.task, c.flags.iter().map(|f| f.f.as_str()).collect::<Vec<_>>().join(" ")).to_lowercase();
    format!(
        "<article class=\"cmd d-{danger} reveal\" id=\"c-{id}\" data-id=\"{id}\" data-scn=\"{scn}\" data-danger=\"{danger}\" data-search=\"{search}\" style=\"--i:{i}\">\
<header><code class=\"cmd-name\">{name}</code><span class=\"badge b-{danger}\">{dl}</span></header>\
<p class=\"sum\">{summary}</p>\
<pre class=\"ex\"><span class=\"ps\" aria-hidden=\"true\">$</span> {example}</pre>{warn}\
<div class=\"acts\"><button type=\"button\" class=\"btn run\" data-run=\"{id}\">▶ Run</button>\
<button type=\"button\" class=\"btn learn\" data-learn=\"{id}\" aria-pressed=\"false\"><span class=\"tick\" aria-hidden=\"true\"></span><span class=\"lt\">Mark learned</span></button>\
<button type=\"button\" class=\"btn ghost copy\" data-copy=\"{example}\" aria-label=\"Copy example\">Copy</button>\
<a class=\"btn ghost perma\" href=\"#c-{id}\" aria-label=\"Link to {name}\">#</a></div>\
<details><summary>Flags &amp; sample output</summary>{flags}<pre class=\"out\">{output}</pre>\
<p class=\"src\"><span class=\"s-{sample}\">{src}</span> <a href=\"{docs}\" target=\"_blank\" rel=\"noopener\">man page ↗</a></p></details></article>",
        danger = esc(&c.danger),
        dl = danger_label(&c.danger),
        id = esc(&c.id),
        scn = esc(&c.scenario),
        search = esc(&search),
        name = esc(&c.name),
        summary = esc(&c.summary),
        example = esc(&c.example),
        output = esc(c.output.trim_start_matches('\n')),
        sample = esc(&c.sample),
        docs = esc(&c.docs),
    )
}

fn in_scenario<'a>(f: &'a File, s: &'a str) -> impl Iterator<Item = &'a Command> + 'a {
    f.command.iter().filter(move |c| c.scenario == s)
}

fn render(f: &File) -> BTreeMap<&'static str, String> {
    let mut out = BTreeMap::new();

    // Scenario cards with progress rings.
    let mut cards = String::new();
    for (i, s) in f.scenario.iter().enumerate() {
        let n = in_scenario(f, &s.id).count();
        let _ = write!(
            cards,
            "<a class=\"scard reveal\" href=\"#s-{id}\" data-scn=\"{id}\" style=\"--i:{i}\">\
<span class=\"ring\"><svg viewBox=\"0 0 44 44\" aria-hidden=\"true\"><circle class=\"r-bg\" cx=\"22\" cy=\"22\" r=\"19\"/><circle class=\"r-fg\" cx=\"22\" cy=\"22\" r=\"19\" pathLength=\"100\"/></svg><span class=\"glyph\">{glyph}</span></span>\
<span class=\"st\"><b>{title}</b><small><span class=\"done\">0</span>/{n} learned</small></span><span class=\"sn\">{num:02}</span></a>",
            id = esc(&s.id),
            glyph = esc(&s.glyph),
            title = esc(&s.title),
            num = i + 1
        );
    }
    out.insert("SCENARIO_CARDS", cards);

    // Command sections.
    let mut secs = String::new();
    let mut opts = String::new();
    let mut sheet = String::new();
    for (si, s) in f.scenario.iter().enumerate() {
        let list: String = in_scenario(f, &s.id).enumerate().map(|(i, c)| card(c, i)).collect();
        let n = in_scenario(f, &s.id).count();
        let _ = write!(
            secs,
            "<section class=\"scn\" id=\"s-{id}\" data-scn=\"{id}\"><header class=\"scn-h reveal\"><span class=\"scn-g\" aria-hidden=\"true\">{glyph}</span><div><p class=\"kicker\">Scenario {num:02} · {n} commands</p><h3>{title}</h3><p>{blurb}</p></div>\
<span class=\"scn-prog\"><span class=\"done\">0</span>/{n}</span></header><div class=\"cmd-grid\">{list}</div></section>",
            id = esc(&s.id),
            glyph = esc(&s.glyph),
            title = esc(&s.title),
            blurb = esc(&s.blurb),
            num = si + 1
        );
        let _ = write!(opts, "<option value=\"{}\">{}</option>", esc(&s.id), esc(&s.title));
        let rows: String = in_scenario(f, &s.id)
            .map(|c| {
                format!(
                    "<tr class=\"d-{d}\"><td><code>{ex}</code></td><td>{task}{mark}</td></tr>",
                    d = esc(&c.danger),
                    ex = esc(&c.example),
                    task = esc(&c.task),
                    mark = match c.danger.as_str() {
                        "destructive" => " <b class=\"cs-w\">⚠ destructive</b>",
                        "careful" => " <b class=\"cs-c\">careful</b>",
                        _ => "",
                    }
                )
            })
            .collect();
        let _ = write!(sheet, "<section class=\"cs-block\"><h3><span aria-hidden=\"true\">{}</span> {}</h3><table><tbody>{rows}</tbody></table></section>", esc(&s.glyph), esc(&s.title));
    }
    out.insert("SECTIONS", secs);
    out.insert("SCENARIO_OPTIONS", opts);
    out.insert("CHEATSHEET", sheet);

    // Sources: every docs page, with the commands that cite it.
    let mut src: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for c in &f.command {
        src.entry(c.docs.as_str()).or_default().push(c.name.as_str());
    }
    let mut list = String::new();
    for (u, names) in &src {
        let short = u.trim_start_matches("https://");
        let mut seen = Vec::new();
        for n in names {
            if !seen.contains(n) {
                seen.push(n);
            }
        }
        let names: Vec<String> = seen.iter().map(|n| esc(n)).collect();
        let _ = write!(list, "<li><a href=\"{u}\" target=\"_blank\" rel=\"noopener\">{s}</a> <span>{n}</span></li>", u = esc(u), s = esc(short), n = names.join(" · "));
    }
    out.insert("SOURCES", list);

    // Data for the terminal and quiz.
    let mut j = String::from("{\"scenarios\":[");
    for (i, s) in f.scenario.iter().enumerate() {
        if i > 0 {
            j.push(',');
        }
        let _ = write!(j, "{{\"id\":{},\"title\":{},\"n\":{}}}", js(&s.id), js(&s.title), in_scenario(f, &s.id).count());
    }
    j.push_str("],\"commands\":[");
    for (i, c) in f.command.iter().enumerate() {
        if i > 0 {
            j.push(',');
        }
        let ans: Vec<String> = c.answers.iter().map(|a| js(a)).collect();
        let _ = write!(
            j,
            "{{\"id\":{},\"s\":{},\"name\":{},\"task\":{},\"ex\":{},\"out\":{},\"ans\":[{}],\"danger\":{},\"sample\":{}}}",
            js(&c.id),
            js(&c.scenario),
            js(&c.name),
            js(&c.task),
            js(&c.example),
            js(c.output.trim_start_matches('\n')),
            ans.join(","),
            js(&c.danger),
            js(&c.sample)
        );
    }
    j.push_str("]}");
    out.insert("DATA", j);

    let sandbox = f.command.iter().filter(|c| c.sample == "sandbox").count();
    out.insert("N_COMMANDS", f.command.len().to_string());
    out.insert("N_SCENARIOS", f.scenario.len().to_string());
    out.insert("N_SANDBOX", sandbox.to_string());
    out.insert("N_MAN", (f.command.len() - sandbox).to_string());
    out.insert("N_DANGER", f.command.iter().filter(|c| c.danger != "safe").count().to_string());
    out.insert("N_SOURCES", src.len().to_string());
    out.insert("REPO", REPO.to_string());
    out
}

fn build() -> Result<(String, usize, usize), String> {
    let raw = fs::read_to_string(DATA).map_err(|e| format!("can't read {DATA}: {e}"))?;
    let file: File = toml::from_str(&raw).map_err(|e| format!("{DATA} has an error:\n{e}"))?;
    validate(&file).map_err(|e| format!("the data needs fixing:\n  • {e}"))?;

    let mut page = fs::read_to_string(TEMPLATE).map_err(|e| format!("can't read {TEMPLATE}: {e}"))?;
    page = page.replace("{{GENERATED_NOTE}}", "Generated by the Rust builder from data/commands.toml. Do not edit by hand; run `cargo run --release`.");
    for (k, v) in render(&file) {
        let slot = format!("{{{{{k}}}}}");
        if !page.contains(&slot) {
            return Err(format!("{TEMPLATE} has no {slot} slot"));
        }
        page = page.replace(&slot, &v);
    }
    if let Some(pos) = page.find("{{") {
        let end = page[pos..].find("}}").map_or((pos + 20).min(page.len()), |e| pos + e + 2);
        return Err(format!("{TEMPLATE} has an unfilled placeholder {}", &page[pos..end]));
    }
    Ok((page, file.command.len(), file.scenario.len()))
}

fn main() {
    let check = env::args().any(|a| a == "--check");
    match build() {
        Ok((page, n, s)) => {
            if check {
                if fs::read_to_string(OUTPUT).unwrap_or_default() != page {
                    eprintln!("✗ {OUTPUT} is out of date. Run `cargo run --release` and commit the result.");
                    process::exit(1);
                }
                println!("✓ {OUTPUT} is up to date ({n} commands in {s} scenarios)");
            } else if let Err(e) = fs::write(OUTPUT, page) {
                eprintln!("✗ can't write {OUTPUT}: {e}");
                process::exit(1);
            } else {
                println!("✓ Built {OUTPUT}: {n} commands in {s} scenarios");
            }
        }
        Err(e) => {
            eprintln!("✗ {e}");
            process::exit(1);
        }
    }
}
