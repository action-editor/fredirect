import { createFileRoute } from "@tanstack/react-router";
import TermsPage, { metadata } from "@/app/(marketing)/terms/page";
import { headFromMetadata } from "@/compat/metadata";

export const Route = createFileRoute("/terms")({
	head: () => headFromMetadata(metadata),
	component: TermsPage,
});
