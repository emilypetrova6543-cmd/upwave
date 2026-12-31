import { Link } from "react-router-dom";

export default function Privacy() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="font-display font-bold text-lg">Upwave</Link>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">Home</Link>
        </div>
      </header>
      <main className="container mx-auto px-6 py-12 max-w-3xl prose prose-slate">
        <h1 className="text-3xl font-bold mb-6">Privacy Policy</h1>
        <p className="text-muted-foreground mb-4">Last updated: May 4, 2026</p>
        <p className="mb-4">
          Upwave ("we", "us", or "our") respects your privacy and is committed to protecting your personal data.
          This Privacy Policy explains how we collect, use, and safeguard information when you use our platform.
        </p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Information We Collect</h2>
        <p className="mb-4">Account information (name, email, phone), authentication credentials, transaction history, and usage data necessary to provide the service.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">How We Use Information</h2>
        <p className="mb-4">To operate the platform, process payments, communicate with you, prevent fraud, and comply with legal obligations.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Data Security</h2>
        <p className="mb-4">All data is transmitted over HTTPS and stored with encryption at rest. Passwords are hashed and never stored in plain text.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Your Rights</h2>
        <p className="mb-4">You may request access, correction, or deletion of your personal data by contacting our support team.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Contact</h2>
        <p className="mb-4">For privacy questions, contact us via the customer service page.</p>
      </main>
    </div>
  );
}
