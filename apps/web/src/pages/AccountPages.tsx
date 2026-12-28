// 계정 화면 (DESIGN 11절): 로그인, 가입(찾기 기능이 없음을 분명히), 설정(비밀번호 변경과 로그아웃만), 사용자별 목록.

import { useEffect, useState, type FormEvent } from "react";
import { invalidate, primeMeta } from "../app/cache.ts";
import { Link, navigate } from "../app/router.tsx";
import { useSession } from "../app/session.tsx";
import { useToast } from "../components/Toast.tsx";
import { api, ApiError, type Card } from "../lib/api.ts";
import { CardGrid } from "./ExplorePage.tsx";
import { M } from "../i18n/index.ts";

function messageOf(e: unknown): string {
  if (!(e instanceof ApiError)) return String(e);
  switch (e.code) {
    case "E_LOGIN":
      return M.account.errors.login;
    case "E_USERNAME":
      return M.account.errors.username;
    case "E_USERNAME_TAKEN":
      return M.account.errors.usernameTaken;
    case "E_PASSWORD":
      return M.account.errors.password;
    case "E_PASSWORD_WRONG":
      return M.account.errors.passwordWrong;
    default:
      return e.message;
  }
}

export function LoginPage() {
  const { setUser } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.login(username, password);
      invalidate();
      setUser(r.username);
      navigate({ name: "explore" });
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page page-narrow">
      <h1 className="page-title">{M.common.login}</h1>
      <form className="panel form" onSubmit={submit}>
        <div className="form-fields">
          <div className="field">
            <label className="label" htmlFor="u">
              {M.account.username}
            </label>
            <input id="u" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="p">
              {M.account.password}
            </label>
            <input id="p" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && (
            <p className="text-danger" role="alert">
              {error}
            </p>
          )}
        </div>
        <button className="btn btn-block" disabled={busy}>
          {M.common.login}
        </button>
        <p className="text-muted">
          {M.account.noAccount((s) => (
            <Link to={{ name: "signup" }}>{s}</Link>
          ))}
        </p>
      </form>
    </div>
  );
}

export function SignupPage() {
  const { setUser } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== password2) return setError(M.account.passwordMismatch);
    setBusy(true);
    setError(null);
    try {
      const r = await api.signup(username, password);
      invalidate();
      setUser(r.username);
      navigate({ name: "explore" });
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="page page-narrow">
      <h1 className="page-title">{M.common.signup}</h1>
      <div className="banner banner-warning" role="note">
        {M.account.noRecovery((s) => (
          <strong>{s}</strong>
        ))}
      </div>
      <form className="panel form" onSubmit={submit}>
        <div className="form-fields">
          <div className="field">
            <label className="label" htmlFor="u">
              {M.account.username} <span className="text-muted">{M.account.usernameRule}</span>
            </label>
            <input id="u" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} pattern="[A-Za-z0-9_\-]{3,32}" required />
          </div>
          <div className="field">
            <label className="label" htmlFor="p">
              {M.account.password} <span className="text-muted">{M.account.passwordRule}</span>
            </label>
            <input id="p" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="p2">
              {M.account.passwordAgain}
            </label>
            <input id="p2" className="input" type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required />
          </div>
          <label className="label">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
            {M.account.agree}
          </label>
          {error && (
            <p className="text-danger" role="alert">
              {error}
            </p>
          )}
        </div>
        <button className="btn btn-block" disabled={busy || !agree}>
          {M.common.signup}
        </button>
      </form>
    </div>
  );
}

export function SettingsPage() {
  const { user, setUser } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [next2, setNext2] = useState("");
  // 입력 오류는 폼 안에 남기고, 바꾼 결과는 토스트(사용자 결정 2026-11-09)
  const [msg, setMsg] = useState<string | null>(null);
  const toast = useToast();
  if (user === null) {
    return (
      <p className="page-pad">
        {M.settings.needLogin((s) => (
          <Link to={{ name: "login" }}>{s}</Link>
        ))}
      </p>
    );
  }
  const change = async (e: FormEvent) => {
    e.preventDefault();
    if (next !== next2) return setMsg(M.settings.newPasswordMismatch);
    try {
      await api.changePassword(current, next);
      setCurrent("");
      setNext("");
      setNext2("");
      setMsg(null);
      toast({ kind: "success", text: M.settings.changed });
    } catch (err) {
      setMsg(messageOf(err));
    }
  };
  const logout = async () => {
    await api.logout().catch(() => {});
    invalidate();
    setUser(null);
    navigate({ name: "explore" });
  };
  return (
    <div className="page page-narrow">
      <h1 className="page-title">{M.common.settings}</h1>
      <form className="panel form" onSubmit={change}>
        <h2 className="panel-title">{M.settings.changePassword}</h2>
        <div className="form-fields">
          <div className="field">
            <label className="label" htmlFor="c">
              {M.settings.currentPassword}
            </label>
            <input id="c" className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="n">
              {M.settings.newPassword} <span className="text-muted">{M.account.passwordRule}</span>
            </label>
            <input id="n" className="input" type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="n2">
              {M.settings.newPasswordAgain}
            </label>
            <input id="n2" className="input" type="password" autoComplete="new-password" value={next2} onChange={(e) => setNext2(e.target.value)} required />
          </div>
          {msg && (
            <p className="text-danger" role="alert">
              {msg}
            </p>
          )}
        </div>
        <button className="btn">{M.settings.change}</button>
      </form>
      <div className="panel form">
        <h2 className="panel-title">{M.settings.logout}</h2>
        <button type="button" className="btn btn-secondary" onClick={() => void logout()}>
          {M.settings.logout} ({user})
        </button>
      </div>
    </div>
  );
}

export function UserPage({ username }: { username: string }) {
  const [data, setData] = useState<{ user: string; cards: Card[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    api
      .user(username)
      .then((r) => {
        if (!live) return;
        primeMeta(r.wildcards);
        setData({ user: r.user.username, cards: r.wildcards });
      })
      .catch((e) => live && setError(e instanceof ApiError && e.status === 404 ? M.user.notFound : String(e)));
    return () => {
      live = false;
    };
  }, [username]);
  if (error) return <p className="page-pad text-danger">{error}</p>;
  if (!data) return <p className="page-pad text-muted">{M.common.loading}</p>;
  return (
    <div className="page">
      <h1 className="page-title">{M.user.title(data.user)}</h1>
      {data.cards.length === 0 ? <p className="text-muted">{M.common.nothingYet}</p> : <CardGrid cards={data.cards} showOrigin />}
    </div>
  );
}
