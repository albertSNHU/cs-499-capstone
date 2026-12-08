import { Anchor, Group } from "@mantine/core";

/** Link the gardening workspaces through the shared primary navigation. */
export function AppNavigation() {
  const links = [
    ["Dashboard", "/"],
    ["Growing Trials", "/growing-trials"],
    ["Garden Designer", "/garden-designer"],
    ["What to Grow", "/what-to-grow"],
    ["Plants", "/plants"],
    ["Containers", "/containers"],
  ];

  return (
    <Group component="nav" aria-label="Primary navigation" wrap="wrap">
      {links.map(([label, href]) => (
        <Anchor
          href={href}
          key={href}
          style={{
            alignItems: "center",
            display: "inline-flex",
            minHeight: 44,
          }}
        >
          {label}
        </Anchor>
      ))}
    </Group>
  );
}
