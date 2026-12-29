import React, { useState } from "react";
import CountdownTimer from "../../npm/CountdownTimer";
import comingSoonImage from "../../assets/images/coming_soon_background.jpg";
import { getErrorMessage } from "../../services/api";
import { subscribeNewsletter } from "../../services/storeApi";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ComingSoon = () => {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    const trimmedEmail = email.trim().toLowerCase();
    setMessage("");
    setError("");

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await subscribeNewsletter(trimmedEmail);
      setMessage(response?.message || "Thank you for joining the private client list.");
      setEmail("");
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          "Your subscription could not be saved. Please try again.",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="coming_soon"
      className="w-full object-cover aspect-auto bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: `url(${comingSoonImage})` }}
    >
      <div className="min-h-screen max-w-[771px] mx-auto md:mx-auto lg:mx-auto flex justify-center bg-cover bg-center bg-no-repeat relative md:px-0 lg:px-0">
        <div className=" lg:h-[407px] w-full mt-[120px] md:mt-40 lg:mt-[212px] absolute">
          {/* Heading */}
          <h1 className="lg:w-[771px] lg:h-[145px] text-[30px] mb-5 md:mb-0 md:text-[70px] lg:text-[100px]  flex items-center justify-center uppercase text-[#222222]  font-sans font-bold">
            Coming Soon
          </h1>

          {/* Subtitle */}
          <p className="font-sans text-[14px] font-normal text-[#222222] text-center leading-6  mb-[45px] px-4 md:px-0 lg:px-0">
            Sorry, we couldn't find the page you were looking for. We suggest
            that you
            <br />
            return to home page.
          </p>

          {/* Countdown */}
          <div className="flex justify-center font-sans mb-[49px]">
            <CountdownTimer />
          </div>

          {/* Email + Join */}
          <form
            onSubmit={handleSubmit}
            noValidate
            className="mx-auto flex w-full min-w-0 flex-col justify-center gap-x-5 gap-y-3 px-4 md:w-[520px] md:flex-row md:px-0 lg:ml-3 lg:w-[720px] lg:flex-row"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError("");
                if (message) setMessage("");
              }}
              disabled={submitting}
              placeholder="Your email address"
              aria-label="Email address"
              autoComplete="email"
              aria-invalid={Boolean(error)}
              className="box-border h-[60px] min-w-0 flex-1 border border-[#E4E4E4] bg-white pl-[21px] pr-4 pt-5 pb-4 font-sans text-[14px] font-normal text-[#767676] outline-none focus:border-[#222222] disabled:opacity-60 md:w-[400px] lg:w-[550px]"
            />

            <button
              type="submit"
              disabled={submitting}
              className="h-[60px] w-full cursor-pointer bg-black px-8 pt-5 pb-4 text-center font-sans text-[14px] font-medium uppercase text-white transition-colors duration-300 hover:bg-[#767676] disabled:cursor-not-allowed disabled:opacity-60 md:w-[150px]"
            >
              {submitting ? "Joining..." : "Join"}
            </button>
          </form>
          {message && (
            <p role="status" className="mx-auto mt-4 max-w-[620px] px-4 text-center font-sans text-xs text-[#222222]">
              {message}
            </p>
          )}
          {error && (
            <p role="alert" className="mx-auto mt-4 max-w-[620px] px-4 text-center font-sans text-xs text-[#C32929]">
              {error}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};

export default ComingSoon;
