import { Link } from "react-router-dom";

export default function Terms() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <Link to="/" className="font-display font-bold text-lg">Upwave</Link>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">Home</Link>
        </div>
      </header>
      <main className="container mx-auto px-6 py-12 max-w-3xl">
        <h1 className="text-3xl font-bold mb-6">Terms of Service</h1>
        <p className="text-muted-foreground mb-4">Last updated: May 4, 2026</p>
        <p className="mb-4">
          By accessing or using Upwave, you agree to these Terms of Service. Please read them carefully.
        </p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Eligibility</h2>
        <p className="mb-4">You must be at least 18 years old and capable of forming a binding contract to use the platform.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Account Responsibility</h2>
        <p className="mb-4">You are responsible for maintaining the confidentiality of your account credentials and all activity under your account.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Acceptable Use</h2>
        <p className="mb-4">You agree not to misuse the platform, attempt unauthorized access, or engage in fraudulent activity.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Payments</h2>
        <p className="mb-4">All transactions are processed securely. Refunds are handled in accordance with our refund policy.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Termination</h2>
        <p className="mb-4">We may suspend or terminate accounts that violate these terms.</p>
        <h2 className="text-xl font-semibold mt-6 mb-2">Contact</h2>
        <p className="mb-4">Questions? Reach us through the customer service page.</p>
      </main>
    </div>
  );
}
