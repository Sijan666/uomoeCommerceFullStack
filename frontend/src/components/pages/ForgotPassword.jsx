import React, { useState } from "react";
import { Link } from "react-router-dom";
import { FiMail } from "react-icons/fi";
import Button from "../Button";
import Container from "../Container";
import { getErrorMessage } from "../../services/api";
import { forgotPasswordRequest } from "../../services/authApi";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setMessage("");
    setError("");
    setSubmitting(true);

    try {
      const response = await forgotPasswordRequest(email);
      setMessage(response?.message || "Please check your email for the password reset link.");
    } catch (forgotError) {
      setError(getErrorMessage(forgotError, "We could not send the password reset email."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-[82vh] min-w-0 overflow-x-clip bg-[#F8F9FA] py-8 sm:py-12">
      <Container>
        <section className="mx-auto min-w-0 max-w-xl rounded-2xl border border-[#EAEAEA] bg-white p-5 sm:p-8 lg:p-10">
          <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#C32929]">Account recovery</p>
          <h1 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl">Forgot your password?</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#756F66]">Enter your account email and we will send you a secure link to choose a new password.</p>

          {error && <p role="alert" className="mt-5 border border-[#E8C9C9] bg-[#FFF8F7] px-3.5 py-3 text-xs leading-relaxed text-[#9F1D2B]">{error}</p>}
          {message && <p role="status" className="mt-5 border border-[#DCD7CF] bg-[#F7F5F2] px-3.5 py-3 text-xs leading-relaxed text-[#171512]">{message}</p>}

          <form onSubmit={submit} className="mt-6 space-y-4">
            <label className="block text-[10px] font-medium uppercase tracking-[0.14em] text-[#57524B]">
              Email address
              <input type="email" name="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" className="mt-1.5 w-full min-w-0 border border-[#DCD7CF] px-3.5 py-3.5 text-xs normal-case outline-none transition-colors focus:border-[#171512]" />
            </label>
            <Button type="submit" disabled={submitting} btnText={<><FiMail aria-hidden="true" /> {submitting ? "Sending..." : "Send reset link"}</>} className="flex w-full items-center justify-center gap-2 rounded-full bg-[#171512] py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-200 hover:bg-[#C32929] disabled:opacity-60" />
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAEAEA] pt-5 text-xs text-[#756F66]">
            <Link to="/login" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Back to sign in</Link>
            <Link to="/register" className="cursor-pointer font-medium text-[#171512] underline underline-offset-4">Create account</Link>
          </div>
        </section>
      </Container>
    </main>
  );
};

export default ForgotPassword;
