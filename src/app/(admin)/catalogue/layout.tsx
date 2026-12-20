import ChannelTabs from "@/components/ChannelTabs";

export default function CatalogueLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChannelTabs
        tabs={[
          { href: "/catalogue/offline", label: "Offline" },
          { href: "/catalogue/online", label: "Online" },
        ]}
      />
      {children}
    </>
  );
}
