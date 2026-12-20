import ChannelTabs from "@/components/ChannelTabs";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChannelTabs
        tabs={[
          { href: "/admin", label: "Offline" },
          { href: "/admin/storefront", label: "Online" },
        ]}
      />
      {children}
    </>
  );
}
