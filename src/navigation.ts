import { reduced } from "./motion";
export let flight = -1;
let frame = 0;
function stop() {
  cancelAnimationFrame(frame);
  flight = -1;
}
export function navigation(track: (event: string) => void) {
  for (const type of ["wheel", "touchstart", "keydown"])
    addEventListener(type, stop, { passive: true });
  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach(
    (el) =>
      (el.onclick = (e) => {
        e.preventDefault();
        stop();
        const target = document.querySelector<HTMLElement>(el.hash)!;
        target.tabIndex = -1;
        const focus = () => target.focus({ preventScroll: true });
        if (el.id === "phone") track("phone");
        if (
          el.id !== "phone" ||
          reduced.matches ||
          document.querySelector("#pause")?.getAttribute("aria-pressed") ===
            "true"
        ) {
          target.scrollIntoView({
            behavior: reduced.matches ? "instant" : "smooth",
          });
          focus();
          return;
        }
        const from = scrollY,
          start = performance.now();
        function travel(now: number) {
          const t = Math.min(1, (now - start) / 1750);
          flight = t * t * (3 - 2 * t);
          scrollTo(0, from + (target.offsetTop - from) * flight);
          if (t < 1) frame = requestAnimationFrame(travel);
          else {
            stop();
            focus();
          }
        }
        frame = requestAnimationFrame(travel);
      }),
  );
}
