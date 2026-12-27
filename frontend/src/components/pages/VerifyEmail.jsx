import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { FiCheckCircle, FiMail, FiRefreshCw } from "react-icons/fi";
import Button from "../Button";
import Container from "../Container";
import { getErrorMessage } from "../../services/api";
import {
  resendVerificationRequest,
  verifyEmailRequest,
} from "../../services/authApi";

const VerifyEmail = () => {
  const { token } = useParams();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [status, setStatus] = useState(token ? "verifying" : "idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const verifiedTokenRef = useRef("");

  useEffect(() => {
    if (!token || verifiedTokenRef.current === token) return;
    verifiedTokenRef.current = token;
    let active = true;

    verifyEmailRequest(token)
      .then((response) => {
        if (!active) return;
        setStatus("verified");
        setMessage(response?.message || "Your email has been verified. You can now sign in.");
      })
      .catch((verifyError) => {
        if (!active) return;
        setStatus("error");
        setError(getErrorMessage(verifyError, "This verification link is invalid or has expired."));
      });

    return () => {
      active = false;
    };
  }, [token]);

  const resend = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      const response = await resendVerificationRequest(email);
      setMessage(response?.message || "Verification email sent successfully.");
    } catch (resendError) {
      setError(getErrorMessage(resendError, "We could not resend the verification email."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[82vh] min-w-0 overflow-x-clip bg-[#F8F9FA] py-8 sm:py-12">
      <Container>
        <section className="mx-auto min-w-0 max-w-xl rounded-2xl border border-[#EAEAEA] bg-white p-5 sm:p-8 lg:p-10">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#C32929]">UOMO Private Client</p>
          <h1 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl">Verify your email</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#756F66]">Confirm your email address to activate your private client account.</p>

          {status === "verifying" && (
            <p role="status" className="mt-5 border border-[#DCD7CF] bg-[#F7F5F2] px-3.5 py-3 text-xs text-[#171512]">Verifying your email address...</p>
          )}

          {status === "verified" && (
            <div role="status" className="mt-5 flex items-start gap-2 border border-[#DCD7CF] bg-[#F7F5F2] px-3.5 py-3 text-xs leading-relaxed text-[#171512]">
              <FiCheckCircle aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          {error && <p role="alert" className="mt-5 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]">{error}</p>}
          {message && status !== "verified" && <p role="status" className="mt-5 border border-[#DCD7CF] bg-[#F7F5F2] px-3.5 py-3 text-xs leading-relaxed text-[#171512]">{message}</p>}

          {status !== "verified" && (
            <form onSubmit={resend} className="mt-6 space-y-4">
              <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
                Email address
                <input type="email" name="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3.5 text-xs normal-case outline-none transition-colors focus:border-[#171512]" />
              </label>
              <Button type="submit" disabled={submitting} btnText={<><FiRefreshCw aria-hidden="true" /> {submitting ? "Sending..." : "Resend verification email"}</>} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#171512] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-[#C32929] disabled:opacity-60" />
            </form>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEAEA] pt-5 text-xs text-[#756F66]">
            <Link to="/login" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Back to sign in</Link>
            <Link to="/register" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Create account</Link>
          </div>
        </section>
      </Container>
    </main>
  );
};

export default VerifyEmail;
