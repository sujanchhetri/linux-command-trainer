<div align="center">

# 🖥️ Linux Command Trainer

**An interactive trainer for 80 everyday Linux commands, grouped by the problem you're solving, with an animated CRT terminal, progress rings, a quiz and a printable cheat sheet.**

[![Live site](https://img.shields.io/badge/live-sujanchhetri.github.io%2Flinux--command--trainer-7dffa8?style=for-the-badge&labelColor=030604)](https://sujanchhetri.github.io/linux-command-trainer/)

![Rust](https://img.shields.io/badge/Rust-builder-000?logo=rust)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/hosted%20on-GitHub%20Pages-222?logo=github)
![Check](https://github.com/sujanchhetri/linux-command-trainer/actions/workflows/check.yml/badge.svg)
![Visitors](https://hits.sh/sujanchhetri.github.io/linux-command-trainer.svg?label=visitors&color=7dffa8)

<img src="assets/preview-desktop.png" alt="Linux Command Trainer on desktop" width="720">

</div>

## What's on it

- **80 commands in 12 real-world scenarios:** Disk is full · Something is eating CPU · Who is logged in? · Is the service running? · Network not working · Find that file · Permissions denied · Read the logs · Users and groups · Packages · Archives and transfer · SSH.
- **Every command card** has what it does, an example, the flags worth knowing, a sample of its output, a danger level (safe / careful / destructive, with a warning saying what can go wrong) and a link to its man page.
- **Real output.** 67 of the 80 samples were captured by running the example in an Ubuntu 24.04 sandbox (lines about the sandbox itself trimmed). The other 13 can't run there (no systemd, no outbound ping, no login records), so they follow the format in the man page and are labelled that way.
- **Animated CRT terminal:** press ▶ Run and it types the command character by character, then prints the output. Replay, skip, random and clear controls; start another command mid-typing and the old one gets a `^C`.
- **Learned ticks** per command, a progress ring per scenario and an overall ring, all saved in `localStorage`. Finishing a scenario fires confetti.
- **Search** across names, flags and descriptions, plus safe / careful / destructive filters and "hide learned".
- **Quiz:** "Which command shows disk usage per folder?" as multiple choice, or type the command from memory. Typed answers are matched loosely: flag order, bundling (`-s -h` = `-sh`), `sudo`, quotes, case and file names don't matter, and you get a hint for a right command with different flags or a typo. Streak and best streak (saved).
- **Printable cheat sheet** view with its own print stylesheet (about three A4 pages).
- **Deep links** to any command: `#c-rsync` opens the card and runs it in the terminal.
- **Motion:** boot-log hero, scanlines, phosphor glow and flicker, reveal-on-scroll, counters, a scroll progress bar, pointer glow. All of it respects `prefers-reduced-motion`.

<p align="center"><img src="assets/preview-terminal.png" alt="The terminal running du | sort next to the Disk is full scenario" width="720"></p>
<p align="center"><img src="assets/preview-mobile.png" alt="Mobile view" width="260"></p>

## How it's built

```
data/commands.toml     ← scenarios and commands: example, sample output, flags, danger, man page
templates/page.html    ← page layout and styles (CRT look, print CSS)
src/main.rs            ← Rust builder: validates the data and writes index.html
ts/*.ts                ← TypeScript: terminal, progress, search, quiz + answer matcher, effects
assets/js/             ← compiled JavaScript (committed, served by Pages)
```

The Rust builder checks the data before it writes `index.html`:

- command and scenario ids are unique slugs (they become `#c-id` links), and every command points at a real scenario;
- every scenario has at least three commands, so the quiz always has options;
- danger is `safe`, `careful` or `destructive`, and the last two must carry a warning;
- `sample` says whether the output was run (`sandbox`) or follows the man page (`man`);
- the example starts with the command it teaches, and quiz prompts are unique;
- man page links are `https://` and point at man7.org (with the section in the path matching the file name) or manpages.debian.org.

It escapes every value, embeds the terminal and quiz data as JSON, and fails if any `{{PLACEHOLDER}}` is left unfilled.

## Add a command

1. Add a `[[command]]` block to `data/commands.toml`:

   ```toml
   [[command]]
   id = "free-w"                      # lowercase, digits, '-'; becomes #c-free-w
   scenario = "cpu"                   # disk · cpu · who · service · network · find · perms · logs · users · packages · archives · ssh
   name = "free -w"
   summary = "One sentence on what it does."
   task = "shows memory with buffers and cache split out"   # finishes "Which command …?"
   example = "free -hw"
   answers = ["free -w"]              # other spellings the typed quiz should accept
   sample = "sandbox"                 # "sandbox" if you ran it, "man" if it follows the man page
   output = '''
   paste the real output here'''
   flags = [
     { f = "-w", d = "wide output" },
   ]
   danger = "safe"                    # safe · careful · destructive (the last two need `warning = "…"`)
   docs = "https://man7.org/linux/man-pages/man1/free.1.html"
   ```

2. Rebuild and check:

   ```sh
   cargo run --release        # writes index.html, or explains what's wrong with the data
   ```

## Run it locally

```sh
npm ci && npm run build      # compile TypeScript → assets/js
cargo run --release          # build index.html from the data
python3 -m http.server       # open http://localhost:8000
```

CI (`.github/workflows/check.yml`) type-checks and compiles the TypeScript, fails if the committed JS is stale, and runs `cargo run --release -- --check` to validate the data and confirm `index.html` is current.

## Licence

MIT © Sujan Chhetri · Built by Sujan Chhetri · [Najus Digital](https://najusdigital.com)
