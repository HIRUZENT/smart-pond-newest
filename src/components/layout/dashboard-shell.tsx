
"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Boxes,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Droplets,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  X,
  Users,
  Waves,
  Wallet,
} from "lucide-react";

import type { UserRole } from "@/generated/prisma/enums";
import PushNotificationManager from "@/components/push-notification-manager";
import NotificationBell from "@/components/layout/notification-bell";
import AppToastHost from "@/components/ui/app-toast-host";
import { notifyApp } from "@/lib/app-toast";

type DashboardUser = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
};

type NavigationItem = {
  label: string;
  href: string;
  icon: React.ElementType;
  adminOnly?: boolean;
};

// ============================================
// NAVIGATION CONFIGURATION
// ============================================

const navigation: NavigationItem[] = [
  {
    label: "Monitoring Kualitas Air",
    href: "/monitoring",
    icon: Droplets,
  },
  {
    label: "Jadwal & Pengingat",
    href: "/reminders",
    icon: CalendarClock,
  },
  {
    label: "Catat Aktivitas Operasional",
    href: "/activities",
    icon: ClipboardList,
  },
  {
    label: "Aktivitas & Biaya",
    href: "/operations",
    icon: Wallet,
  },
  {
    label: "Kelola Pengguna",
    href: "/users",
    icon: Users,
    adminOnly: true,
  },
  {
    label: "Kelola Kolam & Perangkat",
    href: "/ponds",
    icon: Waves,
    adminOnly: true,
  },
  {
    label: "Kelola Stok",
    href: "/inventory",
    icon: Boxes,
  },
];

export default function DashboardShell({
  user,
  children,
}: {
  user: DashboardUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // Tutup drawer dengan tombol Escape saat tampilan mobile.
  useEffect(() => {
    if (!mobileSidebarOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileSidebarOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileSidebarOpen]);

  // ============================================
  // ROLE AUTHORITY
  // ============================================

  const isAdmin = user.role === "ADMIN";

  const roleLabel =
    isAdmin ? "Admin" : "Pengelola Tambak";

  // ADMIN:
  // - Semua menu dapat diakses.
  //
  // PENGELOLA menggabungkan tugas Pengelola Tambak dan Petugas Operasional.
  // ADMIN mengelola akun, kolam, dan perangkat; kedua role dapat mengakses
  // seluruh fitur operasional.

  const visibleNavigation = navigation.filter(
    (item) => !item.adminOnly || isAdmin
  );

  // ============================================
  // ACTIVE NAVIGATION
  // ============================================

  const activeItem = visibleNavigation.find(
    (item) =>
      pathname === item.href ||
      pathname.startsWith(item.href + "/")
  );

  const title =
    activeItem?.href === "/monitoring"
      ? "Monitoring Kualitas Air Kolam"
      : activeItem?.label ??
      (pathname === "/dashboard"
        ? "Dashboard"
        : "SMART-POND");

  // ============================================
  // USER PROFILE
  // ============================================

  const initials = user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  // ============================================
  // LOGOUT
  // ============================================

  async function handleLogout() {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
      });

      if (!response.ok) {
        throw new Error("Logout gagal");
      }

      router.replace("/login");
      router.refresh();
    } catch {
      notifyApp({
        type: "error",
        title: "Logout gagal",
        message: "Tidak dapat melakukan logout. Silakan coba kembali.",
      });
    }
  }

  // ============================================
  // RENDER
  // ============================================

  return (
    <div className="min-h-screen bg-white lg:flex">
      <AppToastHost />

      {/* ================================== */}
      {/* MOBILE SIDEBAR DRAWER */}
      {/* ================================== */}

      <div
        className={`
    fixed inset-0 z-40 lg:hidden
    ${mobileSidebarOpen ? "pointer-events-auto" : "pointer-events-none"}
  `}
        aria-hidden={!mobileSidebarOpen}
        inert={!mobileSidebarOpen}
      >
        {/* BACKDROP */}

        <button
          type="button"
          aria-label="Tutup menu navigasi"
          tabIndex={mobileSidebarOpen ? 0 : -1}
          onClick={() => setMobileSidebarOpen(false)}
          className="absolute inset-0 bg-slate-900/40 backdrop-blur-[1px]"
          style={{
            opacity: mobileSidebarOpen ? 1 : 0,
            transition: "opacity 350ms ease-in-out",
          }}
        />

        {/* SIDEBAR PANEL */}

        <aside
          aria-label="Navigasi utama"
          className="
      absolute inset-y-0 left-0 z-50
      flex h-dvh w-[min(82vw,300px)] flex-col
      overflow-hidden rounded-r-2xl
      border border-slate-200
      bg-white shadow-2xl
    "
          style={{
            transform: mobileSidebarOpen
              ? "translate3d(0, 0, 0)"
              : "translate3d(-100%, 0, 0)",
            transition:
              "transform 350ms cubic-bezier(0.22, 1, 0.36, 1)",
            willChange: "transform",
          }}
        >
          {/* BRAND */}

          <div className="flex h-[78px] shrink-0 items-center justify-between border-b border-slate-100 px-5">
            <Image
              src="/logo_smartpond.svg"
              alt="SMART-POND"
              width={300}
              height={90}
              priority
              className="h-auto w-[145px] max-w-[calc(100%-44px)] object-contain object-left"
            />

            <button
              type="button"
              aria-label="Tutup menu navigasi"
              onClick={() => setMobileSidebarOpen(false)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
            >
              <X size={20} />
            </button>
          </div>

          {/* NAVIGATION */}

          <nav className="flex-1 space-y-2 overflow-y-auto p-4">
            {visibleNavigation.map((item) => {
              const Icon = item.icon;

              const active =
                pathname === item.href ||
                pathname.startsWith(item.href + "/");

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileSidebarOpen(false)}
                  className={`
              flex min-h-[48px] items-center gap-3
              rounded-xl px-3 py-3
              text-[13px] transition-colors duration-100
              ${active
                      ? "bg-[#edf4ff] font-semibold text-blue-600"
                      : "bg-[#fcfbfb] text-slate-600 hover:bg-slate-100"
                    }
            `}
                >
                  <Icon size={19} strokeWidth={1.8} className="shrink-0" />

                  <span className="min-w-0 flex-1">
                    {item.label}
                  </span>

                  {active && (
                    <ChevronRight size={17} className="shrink-0" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* ROLE INFO */}

          <div className="border-t border-slate-100 p-4">
            <div className="rounded-xl bg-slate-50 px-3 py-3">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Hak Akses
              </p>

              <p className="mt-1 text-sm font-semibold text-slate-700">
                {roleLabel}
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* ================================== */}
      {/* SIDEBAR DESKTOP */}
      {/* ================================== */}

      <aside
        className="
          sticky top-0 hidden h-screen w-[264px]
          shrink-0 flex-col overflow-hidden
          rounded-2xl border border-slate-200
          bg-white lg:flex
        "
      >

        {/* BRAND LOGO */}

        <div
          className="
            flex h-[80px] shrink-0 items-center
            border-b border-slate-100 px-5
          "
        >
          <Image
            src="/logo_smartpond.svg"
            alt="SMART-POND"
            width={300}
            height={90}
            priority
            className="
              h-auto w-[150px] max-w-full
              object-contain object-left
            "
          />
        </div>

        {/* NAVIGATION */}

        <nav className="flex-1 space-y-2 overflow-y-auto p-4">

          {visibleNavigation.map((item) => {
            const Icon = item.icon;

            const active =
              pathname === item.href ||
              pathname.startsWith(item.href + "/");

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`
                  flex min-h-[48px] items-center gap-3
                  rounded-xl px-3 py-3
                  text-[13px] transition-colors duration-100
                  ${active
                    ? "bg-[#edf4ff] font-semibold text-blue-600"
                    : "bg-[#fcfbfb] text-slate-600 hover:bg-slate-100"
                  }
                `}
              >
                <Icon
                  size={19}
                  strokeWidth={1.8}
                  className="shrink-0"
                />

                <span className="min-w-0 flex-1">
                  {item.label}
                </span>

                {active && (
                  <ChevronRight
                    size={17}
                    className="shrink-0"
                  />
                )}
              </Link>
            );
          })}

        </nav>

        {/* SIDEBAR ROLE INFO */}

        <div className="border-t border-slate-100 p-4">
          <div className="rounded-xl bg-slate-50 px-3 py-3">
            <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Hak Akses
            </p>

            <p className="mt-1 text-sm font-semibold text-slate-700">
              {roleLabel}
            </p>
          </div>
        </div>

      </aside>

      {/* ================================== */}
      {/* MAIN CONTENT AREA */}
      {/* ================================== */}

      <div className="min-w-0 flex-1">

        {/* HEADER */}

        <header
          className="
            sticky top-0 z-30 flex h-[76px] lg:h-[78px]
            items-center justify-between
            border-b border-slate-200
            bg-white px-3 sm:px-7 xl:px-8
          "
        >

          {/* MOBILE: SIDEBAR TOGGLE + BRAND */}

          <div className="flex min-w-0 items-center gap-2 lg:hidden">
            <button
              type="button"
              aria-label={mobileSidebarOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              aria-expanded={mobileSidebarOpen}
              onClick={() => setMobileSidebarOpen((open) => !open)}
              className="
                flex h-9 w-9 shrink-0 items-center justify-center
                rounded-lg text-[#0756ae] transition-colors
                hover:bg-blue-50
              "
            >
              {mobileSidebarOpen ? (
                <PanelLeftClose size={22} strokeWidth={2.1} />
              ) : (
                <PanelLeftOpen size={22} strokeWidth={2.1} />
              )}
            </button>

            <Image
              src="/logo_smartpond.svg"
              alt="SMART-POND"
              width={300}
              height={90}
              priority
              className="h-auto w-[104px] object-contain object-left sm:w-[140px] max-[390px]:w-[88px]"
            />
          </div>

          {/* DESKTOP TITLE */}

          <h1
            className="
              hidden truncate text-[20px]
              font-semibold text-[#242424] lg:block
            "
          >
            {title}
          </h1>

          {/* HEADER RIGHT */}

          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3 lg:gap-4">

            {/* ROLE BADGE: DESKTOP ONLY */}

            <div
              className="
                hidden items-center gap-2
                rounded-full bg-[#e9f1ff]
                px-3 py-1 text-[13px]
                font-medium text-blue-600 lg:flex
              "
            >
              <span
                className="
                  h-[11px] w-[11px] rounded-full
                  border border-blue-500
                "
              />

              {roleLabel}
            </div>

            {/* DIVIDER */}

            <div className="hidden h-9 border-l border-slate-200 lg:block" />

            {/* NOTIFICATIONS */}

            <NotificationBell />

            {/* PROFILE DROPDOWN */}

            <details className="group relative">

              <summary
                className="
                  flex min-h-[44px] cursor-pointer list-none items-center gap-2
                  rounded-full border border-[#dce8f8] bg-[#fbfdff]
                  lg:min-h-0
                  px-2 py-1.5 outline-none sm:gap-3 sm:px-3 sm:py-2
                  lg:gap-2 lg:rounded-none lg:border-0 lg:bg-transparent
                  lg:px-0 lg:py-0
                  [&::-webkit-details-marker]:hidden
                "
              >

                {/* AVATAR */}

                <div
                  className="
                    flex h-8 w-8 shrink-0
                    items-center justify-center rounded-full
                    lg:h-9 lg:w-9
                    bg-[#0b63ce] text-sm font-semibold text-white
                    lg:bg-[#dfe7ff] lg:font-medium lg:text-slate-700
                  "
                >
                  {initials}
                </div>

                {/* USER INFORMATION */}

                <div className="block min-w-0 max-w-[104px] text-left sm:max-w-[150px] lg:max-w-none max-[390px]:max-w-[78px]">

                  <p
                    className="
                      max-w-[104px] truncate
                      text-[11px] font-semibold leading-[14px] text-slate-800
                      sm:max-w-[150px] sm:text-[14px] sm:leading-normal
                      lg:max-w-[145px] lg:text-[13px]
                    "
                  >
                    {user.name}
                  </p>

                  {/* Role label on mobile; email remains unchanged on desktop. */}
                  <span
                    className="
                      mt-1 inline-flex max-w-full truncate
                      rounded-full border border-blue-300 bg-[#f4f8ff]
                      px-1.5 py-[2px] text-[9px] font-medium leading-[11px] text-blue-700
                      sm:px-2 sm:text-[11px] sm:leading-tight lg:hidden
                    "
                  >
                    {roleLabel}
                  </span>

                  <p
                    className="
                      hidden max-w-[165px] truncate
                      text-[11px] text-slate-500 lg:block
                    "
                  >
                    {user.email}
                  </p>

                </div>

                <ChevronDown
                  size={16}
                  className="
                    hidden text-slate-500
                    transition-transform
                    group-open:rotate-180 lg:block
                  "
                />

              </summary>

              {/* DROPDOWN CONTENT */}

              <div
                className="
                  absolute right-0 top-full z-50 mt-3
                  w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200
                  bg-white p-2 shadow-lg
                "
              >

                <div className="border-b border-slate-100 px-3 py-2">

                  <p className="truncate text-xs font-semibold">
                    {user.name}
                  </p>

                  <p className="truncate text-[10px] text-slate-500">
                    {roleLabel}
                  </p>

                </div>

                {/* NOTIFICATION SETTINGS: moved from page banner to profile menu */}
                <div className="border-b border-slate-100 px-2 py-3">
                  <PushNotificationManager />
                </div>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="
                    mt-1 flex w-full items-center
                    gap-2 rounded-lg px-3 py-2
                    text-left text-sm text-red-600
                    hover:bg-red-50
                  "
                >
                  <LogOut size={16} />
                  Keluar
                </button>

              </div>

            </details>

          </div>

        </header>

        {/* PAGE CONTENT */}

        <main
          className="
            mx-auto min-h-[calc(100vh-78px)]
            w-full max-w-[1600px]
            bg-white p-5 sm:p-6 xl:p-8
          "
        >
          {children}
        </main>

      </div>
    </div>
  );
}
