
import { useEffect, useState } from "react";
import { LockKeyhole, Mail, Eye, EyeOff, LogIn } from "lucide-react";
import "./AuthScreen.css";

const REMEMBER_SESSION_KEY = "ecole-jennate-remember-session";

export default function AuthScreen({ onLogin, loading, error }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberSession, setRememberSession] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_SESSION_KEY) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let active = true;
    window.ecoleJennateAuthStorage?.getItem(REMEMBER_SESSION_KEY)
      .then((value) => {
        if (!active || value === null || value === undefined) return;
        const remember = value === "true";
        setRememberSession(remember);
        localStorage.setItem(REMEMBER_SESSION_KEY, String(remember));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  function handleRememberChange(event) {
    const remember = event.target.checked;
    setRememberSession(remember);

    try {
      localStorage.setItem(REMEMBER_SESSION_KEY, String(remember));
    } catch {
      // The native Windows store can still keep this preference.
    }

    window.ecoleJennateAuthStorage?.setItem(
      REMEMBER_SESSION_KEY,
      String(remember)
    ).catch(() => {});
  }

  function handleSubmit(e) {
    e.preventDefault();
    onLogin(email.trim(), password, rememberSession);
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-logo">
          <LockKeyhole size={30} />
        </div>

        <h1>École Jennate</h1>
        <p className="auth-subtitle">Connectez-vous à votre espace</p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="auth-email">Adresse e-mail</label>
          <div className="auth-input">
            <Mail size={18} />
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="votre@email.com"
              autoComplete="username"
              required
            />
          </div>

          <label htmlFor="auth-password">Mot de passe</label>
          <div className="auth-input">
            <LockKeyhole size={18} />
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Votre mot de passe"
              autoComplete="current-password"
              required
            />
            <button
              type="button"
              className="auth-eye"
              onClick={() => setShowPassword(!showPassword)}
              aria-label="Afficher ou masquer le mot de passe"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <label className="auth-remember">
            <input
              type="checkbox"
              checked={rememberSession}
              onChange={handleRememberChange}
            />
            <span>Ne m'oublie pas</span>
          </label>

          {error && <div className="auth-error">{error}</div>}

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading ? "Connexion..." : "Se connecter"}
            {!loading && <LogIn size={18} />}
          </button>
        </form>

        <p className="auth-footer">Accès réservé aux comptes autorisés.</p>
      </section>
    </main>
  );
}
