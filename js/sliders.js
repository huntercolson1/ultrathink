// A finger that lands on a slider may only be on its way down the page. A browser
// moves the slider as soon as it is touched, so nothing is meant until the finger
// has gone sideways, or has been lifted where it came down.
const FAR = 8;

export const sliders = () => {
  let held = null;
  const tell = (input, value) => {
    if (input.value === String(value)) return;
    input.value = value;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
  };
  document.addEventListener('pointerdown', (event) => {
    const input = event.target;
    if (event.pointerType !== 'touch' || !input.matches?.('input[type="range"]')) return;
    held = { input, id: event.pointerId, x: event.clientX, y: event.clientY, value: input.value, meant: false };
  }, true);
  document.addEventListener('pointermove', (event) => {
    if (held?.id !== event.pointerId || held.meant) return;
    const across = Math.abs(event.clientX - held.x);
    held.meant = across > FAR && across > Math.abs(event.clientY - held.y);
  }, true);
  document.addEventListener('input', (event) => {
    if (!held || held.meant || event.target !== held.input || !event.isTrusted) return;
    held.pressed = held.input.value;
    held.input.value = held.value;
    event.stopImmediatePropagation();
  }, true);
  const drop = (event) => {
    if (held?.id !== event.pointerId) return;
    const { input, value, pressed, meant } = held;
    held = null;
    if (event.type === 'pointercancel') tell(input, value);
    else if (!meant && pressed !== undefined) tell(input, pressed);
  };
  document.addEventListener('pointerup', drop, true);
  document.addEventListener('pointercancel', drop, true);
};
