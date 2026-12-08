
import Image from "next/image";

type PageLoadingProps = {
  variant?: "dashboard" | "fullscreen";
  label?: string;
};

export default function PageLoading({
  variant = "fullscreen",
  label = "Memuat SMART-POND...",
}: PageLoadingProps) {
  const isDashboard = variant === "dashboard";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={
        isDashboard
          ? "flex min-h-[calc(100vh-150px)] w-full items-center justify-center bg-white px-5 py-12"
          : "fixed inset-0 z-[100] flex min-h-screen w-full items-center justify-center bg-slate-50/95 px-5 backdrop-blur-sm"
      }
    >
      <div className="flex w-full flex-col items-center text-center">

        {/* LOGO SMART-POND DENGAN LOADING SPINNER */}

        <div className="relative mb-7 flex h-32 w-32 items-center justify-center">

          {/* Lingkaran berputar */}
          <div
            className="
              absolute inset-0
              rounded-full
              border-[3px]
              border-slate-200
              border-t-blue-600
              border-r-cyan-400
              motion-safe:animate-spin
            "
          />

          {/* Logo tetap diam di tengah */}
          <Image
            src="/logo_smartpond2.png"
            alt="SMART-POND"
            width={300}
            height={90}
            priority
            className="
              relative z-10
              h-auto w-[90px]
              object-contain
            "
          />

        </div>

        {/* LOADING TEXT */}

        <p className="text-sm font-semibold text-slate-700">
          {label}
        </p>

        <span className="sr-only">
          Mohon tunggu, halaman sedang dimuat.
        </span>

      </div>
    </div>
  );
}
