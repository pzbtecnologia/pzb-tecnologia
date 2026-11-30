'use strict';

const hero = document.querySelector('.hero');
const universe = hero.querySelector('.universe');
const motionToggle = hero.querySelector('.motion-toggle');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const parallax = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
let frame = null;
let bounds;
let pointerX;
let pointerY;

function resetParallax() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  bounds = null;
  universe.style.removeProperty('--portal-shift');
  universe.style.removeProperty('--star-offset');
}

function drawParallax() {
  frame = null;
  bounds ??= hero.getBoundingClientRect();
  const x = Math.max(-1, Math.min(1, 2 * (pointerX - bounds.left) / bounds.width - 1));
  const y = Math.max(-1, Math.min(1, 2 * (pointerY - bounds.top) / bounds.height - 1));

  universe.style.setProperty('--portal-shift', `translate(${(x * 12).toFixed(2)}px, ${(y * 9).toFixed(2)}px)`);
  universe.style.setProperty('--star-offset', `${(-x * 5).toFixed(2)}px ${(-y * 4).toFixed(2)}px`);
}

hero.addEventListener('pointermove', event => {
  if (document.body.hasAttribute('data-motion-paused') || !parallax.matches || event.pointerType !== 'mouse') return;
  pointerX = event.clientX;
  pointerY = event.clientY;
  if (frame === null) frame = requestAnimationFrame(drawParallax);
}, { passive: true });

hero.addEventListener('pointerleave', resetParallax);
hero.addEventListener('pointercancel', resetParallax);
window.addEventListener('blur', resetParallax);
window.addEventListener('resize', resetParallax);
window.addEventListener('scroll', () => { bounds = null; }, { passive: true });

function syncMotionToggle() {
  motionToggle.hidden = reducedMotion.matches;
}

motionToggle.addEventListener('click', () => {
  const paused = document.body.toggleAttribute('data-motion-paused');
  motionToggle.setAttribute('aria-pressed', String(paused));
  resetParallax();
});

syncMotionToggle();
if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', syncMotionToggle);
if (parallax.addEventListener) parallax.addEventListener('change', resetParallax);

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(([entry]) => {
    universe.toggleAttribute('data-offscreen', !entry.isIntersecting);
    if (!entry.isIntersecting) resetParallax();
  });
  observer.observe(hero);
}
