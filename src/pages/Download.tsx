import { useState } from "react";
import "./Download.css";

const DOWNLOAD_URL =
  "https://expo.dev/artifacts/eas/sc2ydUUFMq-ZhUMS4h0OdDRt-WALapcWuYSARLLpI1k.apk";

const SHARE_URL = "https://dj-ravix-website.vercel.app/download";

export default function Download() {
  const [message, setMessage] = useState("");

  async function shareApp() {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "DJ RAVIX HUB",
          text: "Discover amazing DJ mixes, music and events. Download DJ RAVIX HUB!",
          url: SHARE_URL,
        });
      } else {
        await navigator.clipboard.writeText(SHARE_URL);
        setMessage("Download link copied!");
      }
    } catch (error) {
      if (error instanceof Error && error.name !== "AbortError") {
        setMessage("Sharing was unavailable. Please copy the page link.");
      }
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      setMessage("Download link copied successfully!");
    } catch {
      setMessage("Please copy this link: " + SHARE_URL);
    }
  }

  return (
    <main className="download-page">
      <div className="download-glow download-glow-one" />
      <div className="download-glow download-glow-two" />

      <header className="download-header">
        <a href="/" className="download-brand">
          <img src="/ravix-logo.png" alt="DJ RAVIX HUB" />
          <span>DJ RAVIX <strong>HUB</strong></span>
        </a>
        <span className="download-version">ANDROID APP</span>
      </header>

      <section className="download-hero">
        <div className="download-logo-wrap">
          <img src="/ravix-logo.png" alt="DJ RAVIX HUB app logo" />
        </div>

        <p className="download-eyebrow">YOUR MUSIC. YOUR VIBE. YOUR HUB.</p>

        <h1>
          EXPERIENCE THE
          <span> RAVIX VIBE.</span>
        </h1>

        <p className="download-description">
          Discover amazing DJ mixes, explore music and stay connected
          with events. Your music experience starts here.
        </p>

        <div className="download-actions">
          <a className="download-primary" href={DOWNLOAD_URL}>
            <span className="download-icon">↓</span>
            <span>
              <strong>DOWNLOAD FOR ANDROID</strong>
              <small>Latest version · v1.0.1</small>
            </span>
          </a>

          <button className="download-secondary" onClick={shareApp}>
            ↗ SHARE APP
          </button>

          <button className="download-copy" onClick={copyLink}>
            COPY DOWNLOAD LINK
          </button>
        </div>

        {message && <p className="download-message" role="status">{message}</p>}

        <div className="download-features">
          <div><span>♫</span><strong>DJ MIXES</strong></div>
          <div><span>◈</span><strong>MUSIC</strong></div>
          <div><span>✦</span><strong>EVENTS</strong></div>
        </div>
      </section>

      <section className="download-instructions">
        <p className="download-eyebrow">GET STARTED</p>
        <h2>INSTALL IN THREE SIMPLE STEPS</h2>

        <div className="download-steps">
          <article>
            <span>01</span>
            <h3>Download</h3>
            <p>Tap the download button and allow the APK file to finish downloading.</p>
          </article>
          <article>
            <span>02</span>
            <h3>Install</h3>
            <p>Open the downloaded APK. If Android asks, allow installation from this source.</p>
          </article>
          <article>
            <span>03</span>
            <h3>Enjoy</h3>
            <p>Open DJ RAVIX HUB, explore the mixes and enjoy the experience.</p>
          </article>
        </div>
      </section>

      <footer className="download-footer">
        <p>DJ RAVIX HUB</p>
        <span>SPREAD THE VIBE. SHARE THE MUSIC.</span>
        <a href="/">VISIT WEBSITE</a>
      </footer>
    </main>
  );
}
