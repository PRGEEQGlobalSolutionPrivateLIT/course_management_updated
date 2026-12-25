"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { readSession, isAdmin, isLearner } from "../config/access";
import { permitted } from "../../foundation/store";
import s from "./Sidebar.module.css";

const iconPaths: Record<string, string> = {
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2",

  dashboardsquare:
    "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",

  book:
    "M12 7v14 M12 7C8 3 5 4 3 4v15c4-1 7 0 9 2 2-2 5-3 9-2V4c-2 0-5-1-9 3Z",

  "chart-up":
    "M3 3v18h18 M7 15l5-5 4 3 5-7 M16 6h5v5",

  "clipboard-check":
    "M9 5H5v16h14V5h-4 M9 3h6v4H9z M8 14l3 3 5-6",

  "graduation-cap":
    "M2 9l10-5 10 5-10 5z M6 11v6q6 5 12 0v-6 M22 9v7",

  file:
    "M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6",

  "user-multiple":
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-4 M17 3a4 4 0 0 1 0 8",

  "user-check":
    "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M16 11l2 2 4-4",

  bell:
    "M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4",

  "trending-down":
    "M3 3v18h18 M7 17v-5 M12 17V8 M17 17V5",

  building:
    "M3 21h18 M5 21V3h14v18 M9 7h1 M14 7h1 M9 11h1 M14 11h1 M10 21v-5h4v5",

  network:
    "M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4",

  layers:
    "M12 3 2 8l10 5 10-5z M2 12l10 5 10-5 M2 16l10 5 10-5",

  calendar:
    "M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M7 14h2 M13 14h2 M7 17h2",

  award:
    "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12 M8 14l-2 7 6-3 6 3-2-7",

  "log-out":
    "M10 3H4v18h6 M9 12h13 M17 7l5 5-5 5",

  back:
    "M20 12H4 M10 6l-6 6 6 6",
};

/* ==========================================
   Existing Asset Export
========================================== */

export function Asset({ name }: { name: string }) {
  return (
    <svg
      className={s.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={iconPaths[name] || iconPaths.file} />
    </svg>
  );
}

/* ==========================================
   Course Management - Institution Admin
   College / University / Institution
========================================== */

export const courseGroups = [
  [
    "COURSES",
    [
      ["All Courses", "courses", "book"],

      ["Create Course", "createCourse", "file"],

      ["Course Catalogue", "catalogue", "book"],

      ["Course Offerings", "offerings", "calendar"],
      ["Learning Paths", "learningPaths", "network"],

      ["Course Reviews & Approvals", "review", "clipboard-check"],

      ["Content Library", "contentStudio", "layers"],

      ["Course Reports", "reports", "chart-up"],
      ["Recycle Bin", "recycleBin", "file"],
    ],
  ],
] as const;

/* ==========================================
   Existing Institution Navigation
========================================== */

const institutionLinks = [
  [
    "Institution Setup",
    "/course-management/institution-setup",
  ],
  [
    "Academic Management",
    "/academic-management",
  ],
  [
    "Accreditation Management",
    "/accreditation-management",
  ],
] as const;

/* ==========================================
   Existing Props
========================================== */

type Props = {
  collapsed: boolean;
  moduleView: boolean;
  active: string;
  onToggle: () => void;
  onNavigate: (v: string) => void;
  onLogout: () => void;
  courseView?: boolean;
};

/* ==========================================
   Existing Menu Icon
========================================== */

function MenuIcon({ name }: { name: string }) {
  const [failed, setFailed] = useState(false);

  return failed ? (
    <Asset name={name} />
  ) : (
    <Image
      src={`/assets/assessmenticons/${name}.svg`}
      alt=""
      width={20}
      height={20}
      className={s.icon}
      onError={() => setFailed(true)}
    />
  );
}

/* ==========================================
   Existing Accordion Chevron
========================================== */

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      className={`${s.chevron} ${
        open ? s.rotated : ""
      }`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/* Learner links use the same view names as LearnerDelivery. */
const learnerViews = [
  "Learning Dashboard",
  "My Courses",
  "My Learning Paths",
  "Course Catalogue",
  "Learning Schedule",
  "Learning History",
  "My Performance",
] as const;

type LearnerView = typeof learnerViews[number];
const learnerRoute = "/course-management/learner";
const learningPathsRoute = "/course-management/learning-paths";

function requestedLearnerView(value: string | null): LearnerView {
  // My Learning Paths uses its own route, not the learner view query.
  return learnerViews.find(
    name => name !== "My Learning Paths" && name === value
  ) || "Learning Dashboard";
}

function learnerHref(name: LearnerView) {
  return name === "My Learning Paths"
    ? learningPathsRoute
    : learnerRoute + "?view=" + encodeURIComponent(name);
}

type LearnerLinksProps = {
  current?: LearnerView;
  canNavigateInPlace: boolean;
  onNavigate: (name: string) => void;
  closeMobile: () => void;
};

function LearnerLinks({
  current,
  canNavigateInPlace,
  onNavigate,
  closeMobile,
}: LearnerLinksProps) {
  return (
    <>
      {learnerViews.map(name => {
        const selected = current === name;
        return (
          <Link
            key={name}
            href={learnerHref(name)}
            className={s.childItem + (selected ? " " + s.childActive : "")}
            aria-current={selected ? "page" : undefined}
            onClick={event => {
              // Preserve native new-tab/window gestures and cancelled events.
              if (
                event.defaultPrevented ||
                event.button !== 0 ||
                event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
              ) return;

              // On LearnerDelivery, reset its local player/detail state even
              // if the learner selects the same sidebar view again.
              if (canNavigateInPlace && name !== "My Learning Paths") {
                event.preventDefault();
                onNavigate(name);
              }
              closeMobile();
            }}
          >
            {name}
          </Link>
        );
      })}
    </>
  );
}

// Keep the query hook inside its own Suspense boundary rather than making
// every page that uses the shared Sidebar depend on search parameters.
function LearnerQueryLinks(props: Omit<LearnerLinksProps, "current">) {
  const searchParams = useSearchParams();
  return (
    <LearnerLinks
      {...props}
      current={requestedLearnerView(searchParams?.get("view") || null)}
    />
  );
}

/* ==========================================
   Common Sidebar Component
========================================== */

export default function Sidebar({
  collapsed,
  active,
  onToggle,
  onNavigate,
  onLogout,
  courseView = false,
}: Props) {
  const pathname = usePathname() || "";

  const institutionActive =
    institutionLinks.some(
      ([, url]) =>
        pathname === url ||
        pathname.startsWith(url + "/")
    ) ||
    pathname === "/institution-management";

  const catalogueActive =
    pathname === "/course-management/catalogue" ||
    pathname.startsWith("/course-management/catalogue/");

  const allCoursesActive = pathname === "/course-management/all-courses" ||
    pathname.startsWith("/course-management/all-courses/");
  const createCourseActive = pathname === "/course-management/create-course" ||
    pathname.startsWith("/course-management/create-course/");
  const offeringsActive = pathname === "/course-management/offerings" ||
    pathname.startsWith("/course-management/offerings/");
  const reportsActive = pathname === "/course-management/reports" || pathname.startsWith("/course-management/reports/");
  const libraryActive = pathname.startsWith("/course-management/content-library");
  const reviewsActive = pathname === "/course-management/reviews" || pathname.startsWith("/course-management/reviews/");
  const learnerActive = pathname === learnerRoute || pathname.startsWith(learnerRoute + "/");
  const learningPathsActive =
    pathname === "/course-management/learning-paths" ||
    pathname.startsWith("/course-management/learning-paths/");
  const recycleBinActive = pathname === "/course-management/recycle-bin";
  const courseActive = recycleBinActive || learnerActive ||
    allCoursesActive || catalogueActive || createCourseActive || offeringsActive || learningPathsActive || reviewsActive || libraryActive || reportsActive ||
    courseView ||
    pathname === "/course-management";

  const [open, setOpen] = useState<string | null>(
    courseActive
      ? "courses"
      : institutionActive
        ? "institution"
        : null
  );

  const [session, setSession] = useState<
    ReturnType<typeof readSession>
  >(null);

  useEffect(() => {
    if (courseActive) setOpen("courses");
    else if (institutionActive) setOpen("institution");
  }, [pathname, courseActive, institutionActive]);

  /* Existing session handling */

  useEffect(() => {
    const refresh = () => setSession(readSession());

    refresh();

    window.addEventListener("storage", refresh);

    return () =>
      window.removeEventListener("storage", refresh);
  }, [pathname]);

  /* Existing permission checks */

  const allowed = (module: string) =>
    !!session &&
    permitted(
      session.institutionId || "",
      session.role,
      session.email,
      module,
      "view"
    );

  // Reuse the learner roles recognised by sign-in and LearnerDelivery.
  const learnerRole = isLearner(session);

  const institutionItems = institutionLinks.filter(
    ([name]) =>
      name === "Institution Setup"
        ? isAdmin(session)
        : allowed(
            name === "Accreditation Management"
              ? "Accreditation & Quality"
              : name
          )
  );

  /* Existing accordion behaviour */

  const toggle = (key: string) => {
    if (collapsed) {
      onToggle();
      setOpen(key);
    } else {
      setOpen((v) => (v === key ? null : key));
    }
  };

  const [failed, setFailed] = useState(false);

  const closeMobile = () => {
    if (window.innerWidth <= 700 && !collapsed) {
      onToggle();
    }
  };

  const matches = (url: string) =>
    pathname === url ||
    pathname.startsWith(url + "/") ||
    (
      url === "/course-management/institution-setup" &&
      pathname === "/institution-management"
    );

  /* Existing common navigation link */

  const link = (
    name: string,
    url: string,
    icon: string,
    selected = matches(url)
  ) => (
    <Link
      key={name}
      href={url}
      title={name}
      className={`${s.item} ${
        selected ? s.active : ""
      }`}
      aria-current={selected ? "page" : undefined}
      onClick={closeMobile}
    >
      <MenuIcon name={icon} />

      <span className={s.label}>
        {name}
      </span>
    </Link>
  );

  return (
    <>
      <aside
        className={`${s.sidebar} ${s.figmaSidebar} ${
          collapsed ? s.collapsed : ""
        }`}
      >
        {/* Existing Logo */}

        <div className={s.logo}>
          {failed ? (
            <strong>NeuroLXP</strong>
          ) : (
            <Image
              src="/assets/assessmenticons/logo.png"
              alt="NeuroLXP"
              width={204}
              height={76}
              priority
              onError={() => setFailed(true)}
            />
          )}
        </div>

        {/* Common Main Navigation */}

        <nav
          className={`${s.nav} ${s.moduleNav}`}
          aria-label="Main navigation"
        >
          {/* Dashboard */}

          {link(
            "Dashboard",
            "/dashboard",
            "dashboardsquare"
          )}

          {/* Institutions */}

          {institutionItems.length > 0 && (
            <div className={s.group}>
              <button
                type="button"
                title="Institutions"
                className={`${s.item} ${s.parentItem} ${
                  institutionActive ? s.active : ""
                }`}
                aria-expanded={
                  open === "institution" && !collapsed
                }
                onClick={() => toggle("institution")}
              >
                <MenuIcon name="building" />

                <span className={s.label}>
                  Institutions
                </span>

                {!collapsed && (
                  <Chevron
                    open={open === "institution"}
                  />
                )}
              </button>

              {open === "institution" && !collapsed && (
                <div className={s.children}>
                  {institutionItems.map(([name, url]) => (
                    <Link
                      key={name}
                      href={url}
                      className={`${s.childItem} ${
                        matches(url) ? s.childActive : ""
                      }`}
                      aria-current={
                        matches(url) ? "page" : undefined
                      }
                      onClick={closeMobile}
                    >
                      {name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================================
              Course Management
              Course and learning path navigation
          ================================== */}

          {(allowed("Course Management") || learnerRole) && (
            <div className={s.group}>
              <button
                type="button"
                title="Courses"
                className={`${s.item} ${s.parentItem} ${
                  courseActive ? s.active : ""
                }`}
                aria-expanded={
                  open === "courses" && !collapsed
                }
                onClick={() => toggle("courses")}
              >
                <MenuIcon name="book" />

                <span className={s.label}>
                  Courses
                </span>

                {!collapsed && (
                  <Chevron open={open === "courses"} />
                )}
              </button>

              {open === "courses" && !collapsed && (
                <div className={s.children}>
                  {learnerRole ? (
                    learnerActive ? (
                      <Suspense fallback={
                        <LearnerLinks
                          canNavigateInPlace={pathname === learnerRoute && active === "learner"}
                          onNavigate={onNavigate}
                          closeMobile={closeMobile}
                        />
                      }>
                        <LearnerQueryLinks
                          canNavigateInPlace={pathname === learnerRoute && active === "learner"}
                          onNavigate={onNavigate}
                          closeMobile={closeMobile}
                        />
                      </Suspense>
                    ) : (
                      <LearnerLinks
                        current={learningPathsActive ? "My Learning Paths" : undefined}
                        canNavigateInPlace={false}
                        onNavigate={onNavigate}
                        closeMobile={closeMobile}
                      />
                    )
                  ) : courseGroups[0][1].map(
                    ([name, key]) =>
                      key === "catalogue" ? (
                        <Link
                          key={key}
                          href="/course-management/catalogue"
                          className={`${s.childItem} ${
                            catalogueActive ? s.childActive : ""
                          }`}
                          aria-current={catalogueActive ? "page" : undefined}
                          onClick={closeMobile}
                        >
                          {name}
                        </Link>
                      ) : key === "courses" ? (
                        <Link key={key} href="/course-management/all-courses" className={`${s.childItem} ${allCoursesActive ? s.childActive : ""}`} aria-current={allCoursesActive ? "page" : undefined} onClick={closeMobile}>{name}</Link>
                      ) : key === "createCourse" ? (
                        <Link
                          key={key}
                          href="/course-management/create-course"
                          className={`${s.childItem} ${createCourseActive ? s.childActive : ""}`}
                          aria-current={createCourseActive ? "page" : undefined}
                          onClick={closeMobile}
                        >
                          {name}
                        </Link>
                      ) : key === "offerings" ? (
                        <Link
                          key={key}
                          href="/course-management/offerings"
                          className={`${s.childItem} ${offeringsActive ? s.childActive : ""}`}
                          aria-current={offeringsActive ? "page" : undefined}
                          onClick={closeMobile}
                        >
                          {name}
                        </Link>
                      ) : key === "learningPaths" ? (
                        <Link
                          key={key}
                          href="/course-management/learning-paths"
                          className={s.childItem + (learningPathsActive ? " " + s.childActive : "")}
                          aria-current={learningPathsActive ? "page" : undefined}
                          onClick={closeMobile}
                        >
                          {name}
                        </Link>
                      ) : key === "review" ? (
<Link key={key} href="/course-management/reviews" className={`${s.childItem} ${reviewsActive ? s.childActive : ""}`} aria-current={reviewsActive ? "page" : undefined} onClick={closeMobile}>{name}</Link>
) : key === "contentStudio" ? (
<Link key={key} href="/course-management/content-library" className={`${s.childItem} ${libraryActive ? s.childActive : ""}`} onClick={closeMobile}>{name}</Link>
) : key === "reports" ? (
<Link key={key} href="/course-management/reports" className={`${s.childItem} ${reportsActive ? s.childActive : ""}`} aria-current={reportsActive ? "page" : undefined} onClick={closeMobile}>{name}</Link>
) : key === "recycleBin" ? (
<Link key={key} href="/course-management/recycle-bin" className={`${s.childItem} ${recycleBinActive ? s.childActive : ""}`} aria-current={recycleBinActive ? "page" : undefined} onClick={closeMobile}>{name}</Link>
) : courseView && !recycleBinActive && !reportsActive && !libraryActive && !reviewsActive && !catalogueActive && !allCoursesActive && !createCourseActive && !offeringsActive && !learningPathsActive ? (
                        <button
                          type="button"
                          key={key}
                          className={`${s.childItem} ${
                            active === key
                              ? s.childActive
                              : ""
                          }`}
                          aria-current={
                            active === key
                              ? "page"
                              : undefined
                          }
                          onClick={() => {
                            onNavigate(key);
                            closeMobile();
                          }}
                        >
                          {name}
                        </button>
                      ) : (
                        <Link
                          key={key}
                          href={`/course-management?tab=${key}`}
                          className={s.childItem}
                          onClick={closeMobile}
                        >
                          {name}
                        </Link>
                      )
                  )}
                </div>
              )}
            </div>
          )}

          {/* Existing User Management */}

          {allowed("User Management") &&
            link(
              "User Management",
              "/user-management",
              "user-multiple"
            )}

          {/* Existing Settings */}

          {allowed("Settings & Controls") &&
            link(
              "Settings & Controls",
              "/settings",
              "settings"
            )}
        </nav>

        {/* Existing Logout */}

        <div className={s.bottom}>
          <button
            type="button"
            title="Logout"
            className={s.item}
            onClick={onLogout}
          >
            <MenuIcon name="log-out" />

            <span className={s.label}>
              Logout
            </span>
          </button>
        </div>
      </aside>

      {/* Existing Sidebar Collapse / Expand */}

      <button
        type="button"
        className={`${s.figmaToggle} ${
          collapsed ? s.figmaToggleCollapsed : ""
        }`}
        aria-label={
          collapsed
            ? "Expand sidebar"
            : "Collapse sidebar"
        }
        aria-expanded={!collapsed}
        onClick={onToggle}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <rect
            x="2.5"
            y="2.5"
            width="19"
            height="19"
            rx="3"
            fill="#2D4CC8"
          />

          <path
            d="M10 7.5L14.5 12L10 16.5"
            stroke="#FFFFFF"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </>
  );
}