import ChannelTabs from "@/components/ChannelTabs";

export default function UsersLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChannelTabs
        tabs={[
          { href: "/users/offline", label: "Offline" },
          { href: "/users/online", label: "Online" },
        ]}
      />
      {children}
    </>
  );
}
