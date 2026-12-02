import type { Metadata } from "@/compat/next";
import Link from "@/compat/next-link";

export const metadata: Metadata = {
	title: "Privacy Policy — Action Editor",
	description:
		"What Action Editor and Content Rewards AI collect, why, who it is shared with, and how to have it deleted.",
};

const H2 = "text-5 font-bold text-gray-12";

export default function PrivacyPage() {
	return (
		<main className="dark min-h-screen bg-gray-1 text-gray-12 antialiased">
			<div className="max-w-2xl mx-auto px-5 py-16">
				<p className="text-2 text-sky-11 mb-3">
					<Link href="/">Action Editor</Link>
				</p>
				<h1 className="text-7 font-extrabold tracking-tight mb-2">Privacy Policy</h1>
				<p className="text-2 text-gray-11 mb-8">November 13, 2026</p>
				<div className="space-y-6 text-gray-11 leading-relaxed">
					<p>
						This policy covers Action Editor and Content Rewards AI: the video editor, pipelines,
						publishing tools, link tools and browser extension on actioneditor.com,
						contentrewardsai.com, contentrewardsapp.com, extensiblecontent.com, fredirect.com and
						the other domains we run. The service is operated by Content Rewards AI (“we”). Questions
						and requests go to{" "}
						<a className="text-sky-11" href="mailto:support@actioneditor.com">
							support@actioneditor.com
						</a>
						.
					</p>

					<h2 className={H2}>What we collect</h2>
					<ul className="list-disc pl-5 space-y-2">
						<li>
							<strong className="text-gray-12">Account details.</strong> Your email address and,
							if you give it, your name. If you sign in with Google we receive your Google account
							email, name and profile picture, and whether Google has verified the email.
						</li>
						<li>
							<strong className="text-gray-12">Team seats.</strong> The owner of a team plan can
							give a seat to an email address. If someone types yours, we create an account for that
							address if it has none, put it on their team, and send one email telling you who added
							you and how to leave. The team’s owner and the other people on that team can see the
							address. If the address had no account, it is not added to our customer record system
							until you sign in, and it gets the newsletter only if you ask for it.
						</li>
						<li>
							<strong className="text-gray-12">Your content.</strong> The videos, images, audio,
							documents, transcripts, captions, templates, campaigns and generated media you upload
							or create, and the settings you give them.
						</li>
						<li>
							<strong className="text-gray-12">Connected accounts.</strong> When you connect a
							YouTube, TikTok, Instagram or other social account so we can publish for you, we store
							the access tokens that platform issues, the account name and id, and the results of
							each post.
						</li>
						<li>
							<strong className="text-gray-12">Billing.</strong> Payments are taken by PayPal. We
							never see or store card numbers. We store the
							PayPal subscription or order id, the plan, its status and its renewal date so we know
							what you have paid for.
						</li>
						<li>
							<strong className="text-gray-12">Newsletter preference.</strong> Whether you asked
							for updates, and the subscription status our newsletter provider reports back.
						</li>
						<li>
							<strong className="text-gray-12">Technical data.</strong> Server logs with your IP
							address, browser type, the pages and API routes you call, and timestamps, kept to run
							and secure the service. Marketing pages load Google Tag Manager for site analytics.
						</li>
					</ul>

					<h2 className={H2}>Why we use it</h2>
					<ul className="list-disc pl-5 space-y-2">
						<li>To sign you in, keep your projects, and render, transcribe and generate media.</li>
						<li>To publish to the social accounts you connect, when you ask us to.</li>
						<li>To bill you and give you the features of your plan.</li>
						<li>
							To send account email: sign-in codes and links, receipts and service notices. Product
							updates only if you opted in, and you can opt out in Settings or in any email.
						</li>
						<li>To answer support requests and to prevent abuse and fraud.</li>
					</ul>
					<p>We do not sell your personal data and we do not show third-party advertising.</p>

					<h2 className={H2}>Who we share it with</h2>
					<p>
						We use other companies to run the service. Each receives only what its job needs:
					</p>
					<ul className="list-disc pl-5 space-y-2">
						<li>
							<strong className="text-gray-12">Supabase</strong> hosts our database, sign-in and
							file storage. <strong className="text-gray-12">Vercel</strong> hosts the app.
						</li>
						<li>
							<strong className="text-gray-12">Google</strong> for Sign in with Google, and the
							YouTube API when you publish to YouTube.
						</li>
						<li>
							<strong className="text-gray-12">PayPal</strong> for payments.
						</li>
						<li>
							<strong className="text-gray-12">Resend</strong> sends account email.{" "}
							<strong className="text-gray-12">beehiiv</strong> sends the newsletter and holds your
							subscription status.
						</li>
						<li>
							<strong className="text-gray-12">HighLevel</strong> is our customer record system.
							Your email, name and plan are mirrored there so support can find your account.
						</li>
						<li>
							<strong className="text-gray-12">Rendering and AI compute providers</strong> such as
							Shotstack, Salad and Clore process media on our behalf while a job runs. Files sent to
							them are removed when the job is done.
						</li>
						<li>
							<strong className="text-gray-12">Box</strong> and{" "}
							<strong className="text-gray-12">HighLevel media storage</strong>, if you connect
							them, hold the files you choose to store there.
						</li>
						<li>
							The <strong className="text-gray-12">social platforms</strong> you connect receive the
							posts you publish and your account tokens are used only for that.
						</li>
					</ul>
					<p>
						We may also disclose data when the law requires it, or to protect the service, our
						users or the public.
					</p>

					<h2 className={H2}>Google user data</h2>
					<p>
						Our use of information received from Google APIs adheres to the{" "}
						<a
							className="text-sky-11"
							href="https://developers.google.com/terms/api-services-user-data-policy"
							rel="noreferrer"
							target="_blank"
						>
							Google API Services User Data Policy
						</a>
						, including the Limited Use requirements. Google sign-in data is used only to create and
						sign in to your account. YouTube data is used only to publish the videos you choose, to
						the channel you choose. Publishing to YouTube means you also agree to the{" "}
						<a
							className="text-sky-11"
							href="https://www.youtube.com/t/terms"
							rel="noreferrer"
							target="_blank"
						>
							YouTube Terms of Service
						</a>
						, and Google’s handling of your data is described in the{" "}
						<a
							className="text-sky-11"
							href="https://policies.google.com/privacy"
							rel="noreferrer"
							target="_blank"
						>
							Google Privacy Policy
						</a>
						. You can revoke our access at any time at{" "}
						<a
							className="text-sky-11"
							href="https://myaccount.google.com/permissions"
							rel="noreferrer"
							target="_blank"
						>
							myaccount.google.com/permissions
						</a>
						.
					</p>

					<h2 className={H2}>Cookies</h2>
					<p>
						We set one signed cookie that keeps you signed in, and short-lived cookies during the
						sign-in handshake. Guest mode keeps your work in your own browser storage until you
						create an account. Marketing pages use Google Tag Manager cookies for analytics; the app
						itself sets no advertising cookies.
					</p>

					<h2 className={H2}>Keeping and deleting data</h2>
					<p>
						Your content and account stay until you delete them or ask us to. Email{" "}
						<a className="text-sky-11" href="mailto:support@actioneditor.com">
							support@actioneditor.com
						</a>{" "}
						from your account address to export or delete your account; we complete deletion within
						30 days, except for billing records we must keep and logs that expire on their own
						schedule. Disconnecting a social account removes its tokens straight away.
					</p>

					<h2 className={H2}>Your rights</h2>
					<p>
						Wherever you live, you can ask what we hold about you, have it corrected or deleted, take
						a copy, or object to a use. If you are in the EU, UK or California you have those rights
						by law and we honour them for everyone. We respond within 30 days.
					</p>

					<h2 className={H2}>Security and children</h2>
					<p>
						Data is encrypted in transit and at rest with our providers, access tokens are stored
						encrypted, and staff access is limited to support and operations. No system is perfect;
						tell us at once if you think your account has been misused. The service is not for anyone
						under 13 and we do not knowingly collect their data.
					</p>

					<h2 className={H2}>Changes</h2>
					<p>
						We may update this policy by posting a new version here with a new date. If a change
						matters to how we use your data we will also email account holders. The link tools have
						their own <Link className="text-sky-11" href="/terms">terms</Link>.
					</p>
				</div>
			</div>
		</main>
	);
}
