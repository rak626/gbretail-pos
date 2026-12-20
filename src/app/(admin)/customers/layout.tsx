import ChannelTabs from "@/components/ChannelTabs";

export default function CustomersLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChannelTabs
        tabs={[
          { href: "/customers/offline", label: "Offline" },
          { href: "/customers/online", label: "Online" },
        ]}
      />
      {children}
    </>
  );
}
