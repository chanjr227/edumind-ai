import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isAxiosError } from "axios";

import api from "../services/api";
import BookAnimation from "../components/BookAnimation";
import "../styles/Register.css";

function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const navigate = useNavigate();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (password !== confirmPassword) {
      setError("Password dan konfirmasi password tidak sama.");
      return;
    }

    try {
      setIsLoading(true);

      await api.post("/auth/register", {
        name: name.trim(),
        email: email.trim(),
        password,
      });

      setSuccess("Registrasi berhasil! Mengarahkan ke halaman login...");

      window.setTimeout(() => {
        navigate("/login");
      }, 1200);
    } catch (err: unknown) {
      console.error("Register error:", err);

      if (isAxiosError<{ message?: string; error?: string }>(err)) {
        setError(
          err.response?.data?.message ||
            err.response?.data?.error ||
            "Registrasi gagal. Periksa kembali data yang dimasukkan.",
        );
      } else {
        setError("Terjadi kesalahan. Silakan coba kembali.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="register-page">
      {/* Panel branding dan animasi */}
      <section className="register-brand">
        <div className="register-brand-content">
          <Link to="/login" className="register-logo">
            <span className="register-logo-icon">E</span>
            <span>EduMind AI</span>
          </Link>

          {/* Animasi buku 3D yang sama dengan halaman Login */}
          <div className="register-book-wrapper">
            <BookAnimation />
          </div>

          <div className="register-brand-message">
            <span className="register-eyebrow">SMART LEARNING PLATFORM</span>

            <h1>
              Unlock Your
              <br />
              Potential.
            </h1>

            <p>
              Create your account and discover a smarter way to learn, explore
              knowledge, and achieve your goals with AI-powered education.
            </p>
          </div>

          <div className="register-brand-footer">
            © 2026 EduMind AI. All rights reserved.
          </div>
        </div>
      </section>

      {/* Panel form registrasi */}
      <section className="register-form-section">
        <div className="register-container">
          <div className="register-heading">
            <span className="register-eyebrow">GET STARTED TODAY</span>

            <h2>Create your account</h2>

            <p>Join EduMind AI and start your personalized learning journey.</p>
          </div>

          <form className="register-form" onSubmit={handleSubmit}>
            {/* Nama lengkap */}
            <div className="register-field">
              <label htmlFor="register-name">Full name</label>

              <input
                id="register-name"
                type="text"
                placeholder="Enter your full name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="name"
                required
              />
            </div>

            {/* Email */}
            <div className="register-field">
              <label htmlFor="register-email">Email address</label>

              <input
                id="register-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                required
              />
            </div>

            {/* Password */}
            <div className="register-field">
              <label htmlFor="register-password">Password</label>

              <div className="register-password-wrapper">
                <input
                  id="register-password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Create a password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((previous) => !previous)}
                  className="register-toggle-password"
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* Konfirmasi password */}
            <div className="register-field">
              <label htmlFor="confirm-password">Confirm password</label>

              <div className="register-password-wrapper">
                <input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirm your password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowConfirmPassword((previous) => !previous)
                  }
                  className="register-toggle-password"
                >
                  {showConfirmPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {/* Pesan error */}
            {error && (
              <div className="register-error" role="alert">
                {error}
              </div>
            )}

            {/* Pesan sukses */}
            {success && (
              <div className="register-success" role="status">
                {success}
              </div>
            )}

            {/* Tombol registrasi */}
            <button
              type="submit"
              className="register-button"
              disabled={isLoading}
            >
              {isLoading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <div className="register-back-login">
            <Link to="/login">
              <span>←</span> Back to Login
            </Link>
          </div>

          <div className="register-login-link">
            Already have an account? <Link to="/login">Sign in</Link>
          </div>

          <div className="register-security">
            <span aria-hidden="true">🔒</span>
            Your information is protected and secure.
          </div>
        </div>
      </section>
    </div>
  );
}

export default Register;
