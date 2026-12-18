/** Entry point for the Linux Command Trainer page. */
import { initEffects } from './effects.js';
import { initProgress } from './progress.js';
import { initQuiz } from './quiz.js';
import { initTerminal } from './terminal.js';
import { initUI } from './ui.js';

document.body.classList.remove('no-js');
initEffects();
initProgress();
initTerminal();
initUI();
initQuiz();
