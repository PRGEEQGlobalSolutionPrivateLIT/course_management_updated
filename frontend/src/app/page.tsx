"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, type FormEvent } from "react";
import { load } from "../modules/foundation/store";
import { registry, ready, type Registry } from "../modules/administration/registry";
import { tenantRoles } from "../modules/course-management/config/access";

type Tenant = keyof typeof tenantRoles;
type Institution = Registry["institutions"][number];

const demoPassword = "demo123";
const sessionKey = "neurolxp-course-session";

const tenantTypes = Object.keys(tenantRoles);

// Preserve role names used by existing registered users.
const legacyRoles: Record<string, readonly string[]> = {
  Institution: ["Student", "Trainer", "Participant"],
  Corporate: ["Coordinator"],
  Bootcamp: ["Coordinator"],
  NGO: ["Coordinator", "Trainer", "Learner", "Participant"],
  Government: ["Coordinator", "Trainer", "Learner", "Participant"],
  "Skill Academy": ["Coordinator", "Learner", "Participant"],
};

function rolesForTenant(type: string): string[] {
  const config = tenantRoles[type];
  if (!config) return [];

  return [...new Set([
    config.admin,
    config.coordinator,
    config.instructor,
    config.learner,
    ...(legacyRoles[type] || []),
  ])];
}

const adminRoles = new Set(
  Object.values(tenantRoles).map(config => config.admin)
);

const allRoles = [
  "Super Admin",
  "Platform Admin",
  ...new Set(tenantTypes.flatMap(rolesForTenant)),
];

function normalized(value?: string | null) {
  return (value || "").trim().toLowerCase();
}

function demoEmail(role: string) {
  return `${role.toLowerCase().replace(/\s+/g, ".")}@neurolxp.demo`;
}

function institutionTenantType(data: Registry, item: Institution): string {
  const type = data.tenants.find(t => t.id === item.tenantId)?.type;
  return tenantTypes.find(t => normalized(t) === normalized(type)) || "";
}

function canSelectInstitution(
  data: Registry,
  item: Institution,
  type: string,
  role: string
) {
  if (!type || institutionTenantType(data, item) !== type) return false;
  if (!rolesForTenant(type).includes(role)) return false;
  if (!item.enabled || !normalized(item.adminEmail)) return false;

  // Administrators can enter the handoff screen when it is submitted.
  // Learners, trainers and coordinators require an accepted handoff.
  return adminRoles.has(role)
    ? item.handoff === "Submitted" || item.handoff === "Accepted"
    : item.handoff === "Accepted";
}

export default function Home() {
  const router = useRouter();
  const [tenant, setTenant] = useState<Tenant | "">("");
  const [institution, setInstitution] = useState("");
  const [role, setRole] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Registry | null>(null);

  const institutionAdmin = adminRoles.has(role);
  const platform = role === "Platform Admin" || role === "Super Admin";

  useEffect(() => {
    const refresh = () => setData(registry());

    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);

    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const availableTenants = data
    ? tenantTypes.filter(type =>
        data.institutions.some(item =>
          canSelectInstitution(data, item, type, role)
        )
      )
    : [];

  const choices = data
    ? data.institutions.filter(item =>
        canSelectInstitution(data, item, tenant, role)
      )
    : [];

  const platformEmails = [
    ...new Set(
      (data?.institutions || [])
        .map(item => normalized(item.platformEmail))
        .filter(Boolean)
    ),
  ];

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (
      !role ||
      (!platform && (!tenant || !institution)) ||
      !email.trim() ||
      !password.trim()
    ) {
      setError("Please complete all required fields.");
      return;
    }

    const entered = normalized(email);

    // Re-read the existing registry to verify the latest workspace status.
    const latest = registry();
    const selected = platform
      ? undefined
      : latest.institutions.find(item =>
          item.id === institution &&
          canSelectInstitution(latest, item, tenant, role)
        );

    let validEmail = false;
    let userId = "";

    if (role === "Super Admin") {
      validEmail = entered === demoEmail(role);
      userId = `internal:${entered}`;
    } else if (role === "Platform Admin") {
      validEmail = latest.institutions.some(
        item => normalized(item.platformEmail) === entered
      );
      userId = `internal:${entered}`;
    } else if (selected && institutionAdmin) {
      validEmail = normalized(selected.adminEmail) === entered;
      userId = `${selected.tenantId}:${selected.id}:${entered}`;
    } else if (selected) {
      const matches = (load(selected.id).users || []).filter(user =>
        normalized(user.email) === entered &&
        user.role === role &&
        normalized(user.status) === "active" &&
        (!user.institutionId || user.institutionId === selected.id)
      );

      if (matches.length === 1) {
        validEmail = true;
        // Use the actual saved user ID so learner allocation and progress
        // can be resolved against the same account.
        userId = matches[0].id;
      }
    }

    if (!validEmail || password !== demoPassword) {
      setError(
        "Email is not assigned to this role, or the development password is incorrect."
      );
      return;
    }

    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({
          tenant: platform ? "" : tenant,
          tenantType: platform ? undefined : tenant,
          institution: platform ? null : selected?.name,
          role,
          tenantId: platform ? undefined : selected?.tenantId,
          institutionId: platform ? null : selected?.id,
          userId,
          email: entered,
          demo: true,
        })
      );

      setPassword("");
      setError("");

      router.push(
        role === "Super Admin" || role === "Platform Admin"
          ? "/administration/onboarding"
          : institutionAdmin && selected?.handoff === "Submitted"
            ? "/course-management/handoff"
            : institutionAdmin && selected
              ? ready(selected.id)
                ? "/institution-management"
                : "/course-management/institution-setup"
              : "/dashboard"
      );
    } catch {
      setError(
        "Unable to save the demo session. Enable browser storage and try again."
      );
    }
  }

  return (
    <main className="cm-login">
      <section className="cm-login-card">
        <div className="cm-login-brand">
          <span aria-hidden="true">✳</span>
          <div>
            Neuro<span>LXP</span>
            <small>SPARK YOUR LEARNING POTENTIAL</small>
          </div>
        </div>

        <h1>Welcome Back</h1>
        <p className="cm-login-subtitle">Sign in to your learning workspace</p>

        <form onSubmit={submit}>
          <label htmlFor="cm-role">Actor / Role <b>*</b></label>
          <select
            id="cm-role"
            required
            value={role}
            onChange={e => {
              const r = e.target.value;
              setRole(r);
              setTenant("");
              setInstitution("");
              setEmail(
                r === "Platform Admin" && platformEmails.length === 1
                  ? platformEmails[0]
                  : ""
              );
              setPassword("");
              setError("");
            }}
          >
            <option value="">Select actor</option>
            {allRoles.map(r => <option key={r}>{r}</option>)}
          </select>

          {role && !platform && (
            <>
              <label htmlFor="cm-tenant">Tenant Type <b>*</b></label>
              <select
                id="cm-tenant"
                required
                value={availableTenants.includes(tenant) ? tenant : ""}
                onChange={e => {
                  setTenant(e.target.value as Tenant | "");
                  setInstitution("");
                  setEmail("");
                  setError("");
                }}
              >
                <option value="">Select tenant type</option>
                {availableTenants.map(type => <option key={type}>{type}</option>)}
              </select>
            </>
          )}

          {role && !platform && (
            <>
              <label htmlFor="cm-institution">Institution <b>*</b></label>
              <select
                id="cm-institution"
                required
                disabled={!tenant || !availableTenants.includes(tenant)}
                value={choices.some(item => item.id === institution) ? institution : ""}
                onChange={e => {
                  setInstitution(e.target.value);
                  setEmail(
                    institutionAdmin
                      ? choices.find(item => item.id === e.target.value)?.adminEmail || ""
                      : ""
                  );
                  setError("");
                }}
              >
                <option value="">Select institution</option>
                {choices.map(item => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </>
          )}

          <label htmlFor="cm-email">Email Address <b>*</b></label>
          <input
            id="cm-email"
            type="email"
            autoComplete="username"
            required
            placeholder="Enter email address"
            value={email}
            list={role === "Platform Admin" ? "cm-platform-emails" : undefined}
            onChange={e => setEmail(e.target.value)}
          />

          {role === "Platform Admin" && (
            <datalist id="cm-platform-emails">
              {platformEmails.map(x => <option key={x} value={x} />)}
            </datalist>
          )}

          <label htmlFor="cm-password">Password <b>*</b></label>
          <div className="cm-login-password">
            <input
              id="cm-password"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              required
              placeholder="Enter password"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              aria-pressed={visible}
              onClick={() => setVisible(v => !v)}
            >
              {visible ? "Hide" : "Show"}
            </button>
          </div>

          {role === "Platform Admin" && !platformEmails.length && (
            <p className="cm-login-note">
              No Platform Admin assigned yet. Register an institution first.
            </p>
          )}

          {error && (
            <p className="cm-login-error" role="alert">{error}</p>
          )}

          <button className="cm-login-submit" type="submit">
            Sign In <span aria-hidden="true">→</span>
          </button>
        </form>

        <p className="cm-login-note">Development mode · Dummy authentication</p>
      </section>
    </main>
  );
}
