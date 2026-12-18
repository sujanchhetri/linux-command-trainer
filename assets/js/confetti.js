/** Phosphor-coloured confetti burst on a full-screen canvas. Skipped when motion is reduced. */
import { fitCanvas, rand, reducedMotion } from './motion.js';
const COLOURS = ['#7dffa8', '#3ddc84', '#ffbf3c', '#6fe7ff', '#eaffef'];
let bits = [];
let raf = 0;
export function confetti(originX = 0.5, originY = 0.35, count = 140) {
    if (reducedMotion())
        return;
    const canvas = document.getElementById('confetti');
    if (!canvas)
        return;
    const ctx = fitCanvas(canvas);
    if (!ctx)
        return;
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    for (let i = 0; i < count; i++) {
        const a = rand(0, Math.PI * 2);
        const sp = rand(4, 12);
        bits.push({
            x: W * originX,
            y: H * originY,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - rand(3, 7),
            r: rand(0, Math.PI),
            vr: rand(-0.3, 0.3),
            w: rand(5, 10),
            h: rand(3, 6),
            c: COLOURS[i % COLOURS.length],
            life: rand(70, 120),
        });
    }
    if (raf)
        return;
    const tick = () => {
        ctx.clearRect(0, 0, W, H);
        bits = bits.filter((b) => b.life > 0 && b.y < H + 20);
        for (const b of bits) {
            b.vy += 0.25;
            b.vx *= 0.985;
            b.x += b.vx;
            b.y += b.vy;
            b.r += b.vr;
            b.life -= 1;
            ctx.save();
            ctx.globalAlpha = Math.min(1, b.life / 30);
            ctx.translate(b.x, b.y);
            ctx.rotate(b.r);
            ctx.fillStyle = b.c;
            ctx.shadowColor = b.c;
            ctx.shadowBlur = 6;
            ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
            ctx.restore();
        }
        if (bits.length) {
            raf = requestAnimationFrame(tick);
        }
        else {
            raf = 0;
            ctx.clearRect(0, 0, W, H);
        }
    };
    raf = requestAnimationFrame(tick);
}
