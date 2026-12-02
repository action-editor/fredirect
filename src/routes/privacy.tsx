import { createFileRoute } from "@tanstack/react-router";
import PrivacyPage, { metadata } from "@/app/(marketing)/privacy/page";
import { headFromMetadata } from "@/compat/metadata";

export const Route = createFileRoute("/privacy")({
	head: () => headFromMetadata(metadata),
	component: PrivacyPage,
});
