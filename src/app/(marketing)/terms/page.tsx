import type { Metadata } from "@/compat/next";
import Link from "@/compat/next-link";

export const metadata: Metadata = {
	title: "Terms and Acceptable Use — f(Redirect)",
	description:
		"Rules for short links, bonus pages, and QR codes on f(Redirect) and Content Rewards AI.",
};

export default function TermsPage() {
	return (
		<main className="dark min-h-screen bg-gray-1 text-gray-12 antialiased">
			<div className="max-w-2xl mx-auto px-5 py-16">
				<p className="text-2 text-sky-11 mb-3">
					<Link href="/">f(Redirect)</Link>
				</p>
				<h1 className="text-7 font-extrabold tracking-tight mb-2">
					Terms and Acceptable Use
				</h1>
				<p className="text-2 text-gray-11 mb-8">October 7, 2026</p>
				<div className="space-y-6 text-gray-11 leading-relaxed">
					<p>
						These terms cover short links, bonus pages, QR codes, pixels,
						postbacks, and the other link tools on fredirect.com and in Content
						Rewards AI. Creating an account, or creating or changing a link,
						means you agree to them.
					</p>
					<h2 className="text-5 font-bold text-gray-12">Your links</h2>
					<p>
						You are responsible for every destination, bonus page, social link,
						pixel, webhook, and QR code on your account. That includes a
						destination that changes after you publish the link. You will keep
						those addresses lawful and will not hide where a link actually sends
						people.
					</p>
					<h2 className="text-5 font-bold text-gray-12">
						What you may not link to
					</h2>
					<p>You may not use the service to send people to, or to publish:</p>
					<ul className="list-disc pl-5 space-y-2">
						<li>Malware, phishing, credential theft, scams, or other fraud.</li>
						<li>
							Illegal content, including sexual content involving anyone under
							18.
						</li>
						<li>
							A destination that is disguised, cloaked, or chained through
							another redirect so the person who clicks, or we, cannot see where
							it really goes.
						</li>
						<li>Spam, or content that infringes someone else’s rights.</li>
						<li>Threats, harassment, or other abusive material.</li>
						<li>Anything that is unlawful where you or the visitor are.</li>
					</ul>
					<h2 className="text-5 font-bold text-gray-12">What we may do</h2>
					<p>
						We may review links and the pages they open. If a link points to
						content we consider inappropriate, malicious, deceptive, or
						unlawful, or if your use of the service is malicious or
						inappropriate, we may, without notice:
					</p>
					<ul className="list-disc pl-5 space-y-2">
						<li>Change the redirect destination.</li>
						<li>Turn the link off, or remove a bonus page or QR code.</li>
						<li>
							Suspend or cancel your account, and refuse accounts opened to get
							around that.
						</li>
					</ul>
					<p>
						This page is not a complete list. We may act when a link or an
						account puts visitors or the service at risk, including when the
						destination later changes to something you did not originally set.
					</p>
					<h2 className="text-5 font-bold text-gray-12">Changes</h2>
					<p>
						We may update these terms by posting a new version on this page.
						Creating or changing a link after that update means you accept the
						new version. The service is provided as available. Questions:{" "}
						<a
							className="text-sky-11"
							href="mailto:support@actioneditor.com"
						>
							support@actioneditor.com
						</a>
						.
					</p>
				</div>
			</div>
		</main>
	);
}
