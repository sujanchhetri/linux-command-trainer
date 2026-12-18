/**
 * Tolerant matching for typed quiz answers.
 *
 * Two commands match when every pipeline stage runs the same program with the same set of
 * flags (and the same subcommand, for tools like systemctl or apt). Order of flags, bundling
 * (-s -h = -sh), quotes, sudo, case and operands such as file names or hosts are ignored.
 */
/** Programs whose first operand is a subcommand that changes the meaning. */
const SUBCOMMANDS = new Set(['systemctl', 'apt', 'apt-get', 'apt-cache', 'ip', 'git', 'docker']);
/** Programs whose single-dash options are whole words (-name, -xdev), not bundles. */
const WORD_FLAGS = new Set(['find']);
/** Programs that take old-style flags without a dash as the first operand (ps aux, tar czf). */
const BARE_FLAGS = new Set(['ps', 'tar']);
const IP_OBJECTS = { a: 'address', addr: 'address', address: 'address', r: 'route', ro: 'route', route: 'route', l: 'link', link: 'link' };
export function parse(cmd) {
    const clean = cmd
        .toLowerCase()
        .replace(/[\u2018\u2019\u201c\u201d"'`]/g, '')
        .replace(/^\s*\$\s*/, '')
        .trim();
    return clean
        .split(/\s*(?:\|\||&&|\||;)\s*/)
        .map((seg) => seg.split(/\s+/).filter(Boolean))
        .filter((t) => t.length > 0)
        .map((tokens) => {
        while (tokens[0] === 'sudo')
            tokens.shift();
        const prog = (tokens.shift() ?? '').replace(/^.*\//, '');
        const flags = new Set();
        let sub = '';
        tokens.forEach((t, i) => {
            if (t.startsWith('--')) {
                flags.add(t.split('=')[0]);
            }
            else if (t.startsWith('+') && t.length > 1 && prog !== 'chmod') {
                flags.add(t);
            }
            else if (t.startsWith('-') && t.length > 1) {
                if (/^-\d+$/.test(t) || WORD_FLAGS.has(prog) || t.includes('=')) {
                    flags.add(t.split('=')[0]);
                }
                else {
                    for (const ch of t.slice(1))
                        flags.add(`-${ch}`);
                }
            }
            else if (i === 0 && BARE_FLAGS.has(prog) && /^[a-z]+$/.test(t)) {
                for (const ch of t)
                    flags.add(`-${ch}`);
            }
            else if (!sub && SUBCOMMANDS.has(prog) && /^[a-z][a-z-]*$/.test(t)) {
                sub = prog === 'ip' ? IP_OBJECTS[t] ?? t : t;
            }
        });
        return { prog, sub, flags: [...flags].sort() };
    });
}
const same = (a, b) => a.prog === b.prog && a.sub === b.sub && a.flags.length === b.flags.length && a.flags.every((f, i) => f === b.flags[i]);
export function matches(input, answer) {
    const a = parse(input);
    const b = parse(answer);
    return a.length > 0 && a.length === b.length && a.every((s, i) => same(s, b[i]));
}
export function levenshtein(a, b) {
    const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        let prev = dp[0];
        dp[0] = i;
        for (let j = 1; j <= b.length; j++) {
            const tmp = dp[j];
            dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
            prev = tmp;
        }
    }
    return dp[b.length];
}
/** Grade `input` against the example and extra answers. */
export function grade(input, answers) {
    if (!input.trim())
        return 'wrong';
    if (answers.some((a) => matches(input, a)))
        return 'right';
    const mine = parse(input)[0];
    if (!mine)
        return 'wrong';
    const progs = answers.map((a) => parse(a)[0]).filter(Boolean);
    if (progs.some((p) => p.prog === mine.prog && p.sub === mine.sub))
        return 'flags';
    if (progs.some((p) => p.prog === mine.prog))
        return 'flags';
    if (progs.some((p) => levenshtein(p.prog, mine.prog) <= Math.max(1, Math.floor(p.prog.length / 4))))
        return 'typo';
    return 'wrong';
}
