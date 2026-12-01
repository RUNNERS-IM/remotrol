// The Settings window: one window for everything about this Mac, in Split's Settings look (tabs in the toolbar at the
// top). Tabs: This Mac (seeing it from other computers, permissions), Connection Log, Claude, General, Account, About
// (shared decision 2026-11-07, Remote 1B; Claude added 2026-11-19 3B). The This Mac card in the Remote window, the
// panel and ⌘, open it.
import { useCallback, useEffect, useState } from "react";
import { Bot, CircleUser, History, Info, Laptop, Settings as SettingsIcon, type LucideIcon } from "lucide-react";
import { RunnersAbout, type RunnersT } from "./runners-account/runners-about";
import { BadgePanda, SignInSheet, type CodePurpose, type SignMode } from "./runners-account/runners-account";
import { locale, statusText, t } from "./i18n";
import * as native from "./native";
import type { ClaudeState, Link, LogEntry, MenuCommand, MenuState, PermissionKind, SettingsTab, Status } from "./native";
import { useAppIcon } from "./appIcon";
import pandaSignIn from "./runners-account/assets/panda/signin.webp";
import "./App.css";
import "./runners-account/runners-window.css";
import "./runners-account/runners-account.css";
import "./Settings.css";

const EVERY_MS = 2000;
const mac = navigator.userAgent.includes("Macintosh");

const TABS: { id: SettingsTab; label: () => string; Icon: LucideIcon }[] = [
  { id: "mac", label: () => t("thisMac.title"), Icon: Laptop },
  { id: "log", label: () => t("log.title"), Icon: History },
  { id: "claude", label: () => t("settings.tabClaude"), Icon: Bot },
  { id: "general", label: () => t("settings.tabGeneral"), Icon: SettingsIcon },
  { id: "account", label: () => t("settings.tabAccount"), Icon: CircleUser },
  { id: "about", label: () => t("settings.tabAbout"), Icon: Info },
];

const WEBSITE = "https://runners.im/remote";
const GITHUB = "https://github.com/RUNNERS-IM/remote";
const aboutT: RunnersT = (key, args) => t(key as Parameters<typeof t>[0], args);

/** Loads THIRD_PARTY_NOTICES.md only when asked, so the 600 KB of notices does not slow down opening the window. */
const loadNotices = () => import("../THIRD_PARTY_NOTICES.md?raw").then((file) => file.default);

/** The time, with the day in front once it is not today (the log keeps 7 days). */
function when(at: number): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date().toDateString()) return time;
  return `${date.toLocaleDateString(locale, { month: "short", day: "numeric" })} ${time}`;
}

const BY_KEY = { computer: "log.byComputer", phone: "log.byPhone", claude: "log.byClaude" } as const;

function logLine(entry: LogEntry): string {
  return `${when(entry.at)}  ${t(`log.${entry.what}`, { peer: entry.peer })}`;
}

// The sign-in sheet reads the failure's short code (bad, exists) from the error's message.
function rethrowCode(error: unknown): never {
  throw new Error(native.errorCode(error));
}

function Switch({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={on}
      className={on ? "switch on" : "switch"}
      disabled={disabled}
      onClick={onChange}
    >
      <span className="switch-knob" />
    </button>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="s-row">
      <div className="s-row-line">
        <div className="s-row-text">
          <span className="s-row-title">{title}</span>
          {hint && <span className="s-row-hint">{hint}</span>}
        </div>
        <div className="s-row-space" />
        <div className="s-row-control">{children}</div>
      </div>
    </div>
  );
}

const Separator = () => <div className="s-card-separator" />;

function Permission({ kind, on }: { kind: PermissionKind; on: boolean }) {
  return (
    <Row title={t(`permission.${kind}`)} hint={t(`permission.${kind}Note`)}>
      {/* Why a dot and a word: "on" in grey text was easy to miss, so it was not clear which permission was off
          (decision 2026-11-19 4C). */}
      <span className={on ? "s-permission on" : "s-permission"}>
        <span className="s-permission-dot" aria-hidden />
        {t(on ? "permission.on" : "permission.off")}
      </span>
      {!on && (
        <button type="button" className="rw-button" onClick={() => void native.requestPermission(kind)}>
          {t("permission.openSettings")}
        </button>
      )}
    </Row>
  );
}

function ThisMac({ status, link, onLink }: { status: Status; link: Link; onLink: (link: Link) => void }) {
  return (
    <main className="s-content">
      <section className="s-card s-status">
        <div className="s-status-text">
          <div className="s-status-name">{status.computer}</div>
          <div className="s-status-line">
            <span className={`s-status-dot ${status.state}`} aria-hidden />
            {status.viewers.length > 0 ? t("status.viewers", { names: status.viewers.join(", ") }) : statusText(status.state, status.reason)}
          </div>
        </div>
        {status.viewers.length > 0 && (
          <button type="button" className="rw-button danger" onClick={() => void native.disconnect().then(onLink)}>
            {t("menu.disconnect")}
          </button>
        )}
      </section>
      <section className="s-section">
        <div className="s-card">
          {/* Why: Windows and Linux cannot share their screen yet, so the switch reads off there and cannot be pressed. */}
          <Row title={t("thisMac.allow")} hint={t(status.supported ? (/Macintosh/.test(navigator.userAgent) ? "thisMac.allowHintMac" : "thisMac.allowHint") : "thisMac.allowHintUnsupported")}>
            <Switch
              label={t("thisMac.allow")}
              on={status.supported && link.allowViewing}
              disabled={!status.supported}
              onChange={() => void native.setAllow("allowViewing", !link.allowViewing).then(onLink)}
            />
          </Row>
        </div>
      </section>
      {/* Why: Screen Recording and Accessibility are macOS permissions; Windows and Linux have nothing to turn on. */}
      {status.asksPermissions && (
        <section className="s-section">
          <h2 className="s-section-title">{t("permission.title")}</h2>
          <div className="s-card">
            <Permission kind="screenRecording" on={status.permissions.screenRecording} />
            <Separator />
            <Permission kind="accessibility" on={status.permissions.accessibility} />
          </div>
          {!status.permissions.screenRecording && <p className="s-section-hint">{t("permission.restartNote")}</p>}
        </section>
      )}
    </main>
  );
}

function Log({ link }: { link: Link }) {
  return (
    <main className="s-content">
      <section className="s-section">
        <h2 className="s-section-title">{t("log.title")}</h2>
        <div className="s-card">
          {link.log.length === 0 ? (
            <Row title={t("log.empty")} />
          ) : (
            link.log.slice(0, 100).map((entry, index) => (
              <div key={`${entry.at}-${entry.peer}-${entry.what}`}>
                {index > 0 && <Separator />}
                <Row title={logLine(entry)}>{entry.by && <span className="s-by">{t(BY_KEY[entry.by])}</span>}</Row>
              </div>
            ))
          )}
        </div>
        <p className="s-section-hint">{t("log.subtitle")}</p>
      </section>
    </main>
  );
}

/** The Claude tab: whether Claude Code on this Mac can use Remotrol, the apps Claude may click and type in without
 *  asking, and what Claude did lately (decision 2026-11-19 3B). */
function Claude() {
  const [state, setState] = useState<ClaudeState | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const check = () => void native.claudeState().then(setState);
    check();
    const timer = setInterval(check, EVERY_MS);
    return () => clearInterval(timer);
  }, []);
  if (!state) return null;
  const copy = () =>
    void native.writeClipboard(state.command).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), EVERY_MS);
    });
  return (
    <main className="s-content">
      <section className="s-section">
        <h2 className="s-section-title">{t("claude.connect")}</h2>
        <div className="s-card">
          <Row title={t(state.registered ? "claude.connected" : "claude.notConnected")} hint={t(state.registered ? "claude.connectHint" : "claude.copyHint")}>
            <span className={state.registered ? "s-permission on" : "s-permission"}>
              <span className="s-permission-dot" aria-hidden />
            </span>
            <button type="button" className="rw-button" onClick={copy}>
              {t(copied ? "claude.copied" : "claude.copyCommand")}
            </button>
          </Row>
        </div>
      </section>
      <section className="s-section">
        <h2 className="s-section-title">{t("claude.appsTitle")}</h2>
        <div className="s-card">
          {state.apps.length === 0 ? (
            <Row title={t("claude.appsEmpty")} />
          ) : (
            state.apps.map((app, index) => (
              <div key={app.id}>
                {index > 0 && <Separator />}
                <Row title={app.name} hint={app.name === app.id ? undefined : app.id}>
                  <button type="button" className="rw-button" onClick={() => void native.removeClaudeApp(app.id).then(setState)}>
                    {t("claude.remove")}
                  </button>
                </Row>
              </div>
            ))
          )}
        </div>
        <p className="s-section-hint">{t("claude.appsHint")}</p>
      </section>
      <section className="s-section">
        <h2 className="s-section-title">{t("claude.doneTitle")}</h2>
        <div className="s-card">
          {state.log.length === 0 ? (
            <Row title={t("claude.doneEmpty")} />
          ) : (
            state.log.slice(0, 30).map((entry, index) => (
              <div key={`${entry.at}-${entry.computer}-${entry.what}`}>
                {index > 0 && <Separator />}
                <Row title={`${when(entry.at)}  ${t(`claude.done.${entry.what}`, { computer: entry.computer })}`} />
              </div>
            ))
          )}
        </div>
      </section>
    </main>
  );
}

/** Split's question before the icon goes: hiding it leaves only the Applications folder as a way back. */
function HideAsk({ onCancel, onHide }: { onCancel: () => void; onHide: () => void }) {
  const appIcon = useAppIcon();
  return (
    <div className="ra-cover" onMouseDown={(event) => event.target === event.currentTarget && onCancel()}>
      <div className="ra-sheet s-ask" role="alertdialog" aria-label={t("general.hideAsk")}>
        <img className="s-ask-icon" src={appIcon} alt="" draggable={false} />
        <div className="ra-title">{t("general.hideAsk")}</div>
        <div className="ra-hint">{t("general.trayIconHint")}</div>
        <div className="s-ask-buttons">
          <button type="button" className="rw-button" autoFocus onClick={onCancel}>
            {t("general.cancel")}
          </button>
          <button type="button" className="rw-button default" onClick={onHide}>
            {t("general.ok")}
          </button>
        </div>
      </div>
    </div>
  );
}

function General() {
  const [state, setState] = useState<MenuState | null>(null);
  const [asking, setAsking] = useState(false);
  const [version, setVersion] = useState("");
  useEffect(() => {
    void native.menuState().then(setState);
    void native.version().then(setVersion);
  }, []);
  const run = (name: MenuCommand) => void native.command(name).then(setState);
  return (
    <main className="s-content">
      <section className="s-section">
        <h2 className="s-section-title">{t("general.section")}</h2>
        <div className="s-card">
          <Row title={t("menu.openAtLogin")} hint={t("general.openAtLoginHint")}>
            <Switch label={t("menu.openAtLogin")} on={!!state?.openAtLogin} onChange={() => run("login")} />
          </Row>
          <Separator />
          <Row title={t("menu.autoUpdate")} hint={t("general.autoUpdateHint")}>
            <Switch label={t("menu.autoUpdate")} on={!!state?.autoUpdate} onChange={() => run("autoUpdate")} />
          </Row>
          {state?.canHideIcon && (
            <>
              <Separator />
              <Row title={t("general.trayIcon")} hint={t("general.trayIconHint")}>
                <Switch label={t("general.trayIcon")} on={state.trayIcon} onChange={() => (state.trayIcon ? setAsking(true) : run("trayIcon"))} />
              </Row>
            </>
          )}
          <Separator />
          <Row title={`Remotrol ${version}`}>
            <button type="button" className="rw-button" onClick={() => run("updates")}>
              {t("menu.checkUpdates")}
            </button>
          </Row>
        </div>
      </section>
      {asking && (
        <HideAsk
          onCancel={() => setAsking(false)}
          onHide={() => {
            setAsking(false);
            run("trayIcon");
          }}
        />
      )}
    </main>
  );
}

const NICKNAME_MAX = 30;

/** The nickname row (decision 2026-11-19 2B): one name for all RUNNERS apps, kept on the account server. Saving an
 *  empty box goes back to the part of the email before @. */
function Nickname({ link, onLink }: { link: Link; onLink: (link: Link) => void }) {
  const shown = link.customNickname ? (link.nickname ?? "") : "";
  const [draft, setDraft] = useState(shown);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "long" | "failed">("idle");
  // Why: a nickname loaded from the server after the tab opened fills the box, unless the person is typing.
  useEffect(() => {
    if (state === "idle" || state === "saved") setDraft(shown);
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = draft.trim() !== shown;
  const save = () => {
    if (draft.trim().length > NICKNAME_MAX) {
      setState("long");
      return;
    }
    setState("saving");
    native.setNickname(draft).then(
      (next) => {
        onLink(next);
        setState("saved");
      },
      (error: unknown) => setState(native.errorCode(error) === "format" ? "long" : "failed"),
    );
  };
  const note = state === "long" ? t("account.nicknameLong") : state === "failed" ? t("account.network") : null;
  return (
    <div className="s-row">
      <div className="s-row-line">
        <div className="s-row-text">
          <span className="s-row-title">{t("account.nickname")}</span>
          <span className={note ? "s-row-hint ra-error" : "s-row-hint"}>{note ?? t("account.nicknameHint")}</span>
        </div>
        <div className="s-row-space" />
        <div className="s-row-control">
          <input
            className="ra-field s-nickname"
            value={draft}
            maxLength={NICKNAME_MAX + 10}
            placeholder={link.account?.split("@")[0] ?? ""}
            aria-label={t("account.nickname")}
            onChange={(event) => {
              setDraft(event.target.value);
              setState("idle");
            }}
            onKeyDown={(event) => event.key === "Enter" && changed && save()}
          />
          <button type="button" className="rw-button" disabled={!changed || state === "saving"} onClick={save}>
            {t(state === "saved" && !changed ? "account.saved" : "account.save")}
          </button>
        </div>
      </div>
    </div>
  );
}

function Account({ link, onLink }: { link: Link; onLink: (link: Link) => void }) {
  const [signingIn, setSigningIn] = useState(false);
  const closeSignIn = useCallback(() => setSigningIn(false), []);
  const signIn = useCallback(
    (mode: SignMode, email: string, password: string, code?: string) => native.signIn(mode, email, password, code).then(onLink, rethrowCode),
    [onLink],
  );
  const sendCode = useCallback((purpose: CodePurpose, email: string) => native.sendCode(purpose, email).catch(rethrowCode), []);
  const resetPassword = useCallback(
    (email: string, code: string, password: string) => native.resetPassword(email, code, password).then(onLink, rethrowCode),
    [onLink],
  );
  return (
    <main className="s-content">
      <section className="s-section">
        <h2 className="s-section-title">{t("account.title")}</h2>
        <div className="s-card">
          {link.account ? (
            <>
            <div className="s-row">
              <div className="s-row-line">
                {/* Why the panda and not the email's first letter: the account button in the window shows the panda, and one
                    account should look the same everywhere (kit 0.1.36). */}
                <span className="ra-badge ra-large" aria-hidden>
                  <BadgePanda />
                </span>
                <div className="s-row-text">
                  <span className="s-row-title">{link.nickname ?? link.account}</span>
                  {link.nickname && <span className="s-row-hint">{link.account}</span>}
                </div>
                <div className="s-row-space" />
                <button type="button" className="rw-button" onClick={() => void native.signOut().then(onLink)}>
                  {t("account.signOut")}
                </button>
              </div>
            </div>
            <Separator />
            <Nickname link={link} onLink={onLink} />
            </>
          ) : (
            <div className="s-row">
              <div className="s-row-line">
                <img className="s-account-panda" src={pandaSignIn} alt="" draggable={false} />
                <div className="s-row-text">
                  <span className="s-row-title">{t("account.intro")}</span>
                </div>
                <div className="s-row-space" />
                <div className="s-row-control">
                  <button type="button" className="rw-button default" onClick={() => setSigningIn(true)}>
                    {t("account.signIn")}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
        {link.account && <p className="s-section-hint">{t("account.intro")}</p>}
      </section>
      {signingIn && <SignInSheet lang={locale} signIn={signIn} sendCode={sendCode} resetPassword={resetPassword} onClose={closeSignIn} />}
    </main>
  );
}

export default function Settings() {
  const appIcon = useAppIcon();
  const first = new URLSearchParams(location.search).get("tab");
  const [tab, setTab] = useState<SettingsTab>(TABS.find((x) => x.id === first)?.id ?? TABS[0].id);
  const [status, setStatus] = useState<Status | null>(null);
  const [link, setLink] = useState<Link | null>(null);

  useEffect(() => native.onSettingsTab(setTab), []);
  useEffect(() => {
    const check = () => {
      void native.status().then(setStatus);
      void native.link().then(setLink);
    };
    check();
    const timer = setInterval(check, EVERY_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="window">
      {mac && <header className="titlebar">{t("settings.title")}</header>}
      <nav className="toolbar" role="tablist" aria-label={t("settings.title")}>
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "toolbar-item rw-selected" : "toolbar-item"}
            onClick={() => setTab(id)}
          >
            <Icon size={22} strokeWidth={1.5} aria-hidden />
            <span>{label()}</span>
          </button>
        ))}
      </nav>
      <div className="settings-body">
        {tab === "mac" && status && link && <ThisMac status={status} link={link} onLink={setLink} />}
        {tab === "log" && link && <Log link={link} />}
        {tab === "claude" && <Claude />}
        {tab === "general" && <General />}
        {tab === "account" && link && <Account link={link} onLink={setLink} />}
        {tab === "about" && (
          <div className="settings-about">
            <RunnersAbout
              embedded
              appId="remote"
              appName="Remotrol"
              appIcon={appIcon}
              website={WEBSITE}
              github={GITHUB}
              locale={locale}
              t={aboutT}
              version={native.version}
              openExternal={native.openExternal}
              loadNotices={loadNotices}
            />
          </div>
        )}
      </div>
    </div>
  );
}
