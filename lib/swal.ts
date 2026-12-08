import Swal, {
  type SweetAlertIcon,
  type SweetAlertOptions,
} from "sweetalert2";

type FireArgs =
  | [options: SweetAlertOptions]
  | [title?: string, html?: string, icon?: SweetAlertIcon];

function isInteractiveDialog(options: SweetAlertOptions): boolean {
  return Boolean(
    options.showCancelButton ||
      options.showDenyButton ||
      options.input ||
      options.preConfirm
  );
}

function normalizeArgs(args: FireArgs): SweetAlertOptions {
  const [first, second, third] = args;
  if (typeof first === "object" && first !== null) {
    return first;
  }
  return {
    title: first,
    text: second,
    icon: third,
  };
}

function fire<T = unknown>(...args: FireArgs) {
  const options = normalizeArgs(args);

  if (isInteractiveDialog(options)) {
    return Swal.fire<T>(options);
  }

  const existingCustomClass =
    typeof options.customClass === "object" && options.customClass !== null
      ? options.customClass
      : {};

  const defaultTimer = options.icon === "error" ? 3200 : 2200;

  return Swal.fire<T>({
    ...options,
    toast: true,
    position: options.position ?? "top-end",
    showConfirmButton: false,
    backdrop: false,
    timer: options.timer ?? defaultTimer,
    timerProgressBar: false,
    customClass: {
      container: "nj-swal-toast-container",
      popup: "nj-swal-toast-popup",
      title: "nj-swal-toast-title",
      htmlContainer: "nj-swal-toast-text",
      icon: "nj-swal-toast-icon",
      ...existingCustomClass,
    },
    didOpen: (toast) => {
      toast.addEventListener("mouseenter", Swal.stopTimer);
      toast.addEventListener("mouseleave", Swal.resumeTimer);
      options.didOpen?.(toast);
    },
  });
}

const MinimalSwal = new Proxy(Swal, {
  get(target, prop, receiver) {
    if (prop === "fire") {
      return fire;
    }
    return Reflect.get(target, prop, receiver);
  },
});

export default MinimalSwal;
export { fire };
