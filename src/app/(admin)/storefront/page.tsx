import { redirect } from "next/navigation";

// Storefront management now lives inside the admin section. Keep the old URL
// working for bookmarks and links from older builds.
export default function StorefrontRedirect() {
  redirect("/admin/storefront");
}
