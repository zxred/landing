import { navigation } from "./navigation";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";
import { jelly } from "./motion";
const pages: Record<string, string[]> = {
  "/privacy": [
    "Конфиденциальность",
    "Демонстрационная форма работает в браузере. Введённые данные не отправляются и не сохраняются клиникой. Политика оператора появится до начала приёма заявок.",
  ],
  "/clinic": [
    "О клинике",
    "Dentist — концепт. Адрес, телефон, реквизиты, лицензия, сведения о специалистах, услугах и ценах требуют подтверждения.",
  ],
  "/cookies": [
    "Использование cookie",
    "Выбор «Принять» сохраняется в локальном хранилище браузера. Чтобы увидеть уведомление повторно, очистите данные сайта. Внешние счётчики не подключены.",
  ],
};
const page = pages[location.pathname];
if (page) {
  document.title = page[0] + " — Dentist";
  document.body.innerHTML =
    '<article><h1 style="font-size:clamp(23px,5vw,46px);letter-spacing:-.05em;margin-bottom:32px">' +
    page[0] +
    "</h1><p>" +
    page[1] +
    '</p><a href="/">← Dentist</a></article>';
} else init();
function init() {
  const banner = document.querySelector("aside")!;
  try {
    banner.hidden = localStorage.getItem("dentist-consent") === "yes";
  } catch {
    banner.hidden = false;
  }
  banner.querySelector<HTMLButtonElement>(".dismiss")!.onclick = () => {
    banner.hidden = true;
  };
  let accepted = banner.hidden;
  banner.querySelector("button")!.onclick = () => {
    accepted = banner.hidden = true;
    try {
      localStorage.setItem("dentist-consent", "yes");
    } catch {}
  };
  function track(event: string, value?: number | string) {
    if (accepted)
      window.dispatchEvent(
        new CustomEvent("dentist:metric", { detail: { event, value } }),
      );
  }
  document.querySelectorAll<HTMLElement>(".pill").forEach(jelly);
  let depth = 25;
  addEventListener(
    "scroll",
    () => {
      while (
        depth <= 100 &&
        (scrollY / (document.documentElement.scrollHeight - innerHeight)) *
          100 >=
          depth - 0.2
      ) {
        track("scroll", depth);
        depth += 25;
      }
    },
    { passive: true },
  );
  const form = document.querySelector("form")!,
    tel = form.querySelector<HTMLInputElement>("[type=tel]")!;
  form.addEventListener("focusin", (e) => {
    const el = e.target;
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement)
      track("field", el.name || "consent");
  });
  form.addEventListener(
    "invalid",
    (e) => {
      const field = e.target as HTMLInputElement;
      const error = field.parentElement!.querySelector<HTMLElement>(".error");
      if (error) {
        error.hidden = false;
        field.setAttribute("aria-invalid", "true");
      }
    },
    true,
  );
  tel.oninput = () => {
    let n = tel.value.replace(/\D/g, "").replace(/^[78]/, "").slice(0, 10);
    tel.value = n
      ? "+7 (" +
        n.slice(0, 3) +
        (n.length > 3 ? ") " + n.slice(3, 6) : "") +
        (n.length > 6 ? "-" + n.slice(6, 8) : "") +
        (n.length > 8 ? "-" + n.slice(8) : "")
      : "";
  };
  const status = form.querySelector("p")!;
  form.oninput = (e: Event) => {
    const field = e.target as HTMLInputElement;
    const error = field.parentElement!.querySelector<HTMLElement>(".error");
    if (error && field.validity.valid) {
      error.hidden = true;
      field.removeAttribute("aria-invalid");
    }
    status.style.color = "";
    status.textContent = "Демоформа. Данные не отправляются.";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    track("demo_valid");
    status.textContent = "✓ Всё заполнено верно. Это демо, запись не создана.";
    status.style.color = "#155740";
  };
  document.querySelectorAll("details").forEach(
    (el) =>
      (el.ontoggle = () => {
        if (el.open)
          document.querySelectorAll("details").forEach((other) => {
            if (other !== el) other.open = false;
          });
      }),
  );
  navigation(track);
  if (!window.WebGL2RenderingContext) {
    document.body.classList.add("fallback");
    return;
  }
  import("./scene")
    .then((m) => m.start(track))
    .catch((err) => {
      console.error(err);
      document.body.classList.add("fallback");
    });
}
