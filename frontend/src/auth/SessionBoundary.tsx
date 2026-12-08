"use client";

/** Gate private application pages behind confirmed sessions and account forms. */


import { useState } from "react";
import {
  Alert,
  Button,
  Container,
  Group,
  Loader,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useSession } from "./useSession";

// Show account forms or mount private pages only after the session is confirmed.
export default function SessionBoundary({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    user,
    status,
    error,
    epoch,
    act: sessionAct,
    setError,
    refresh,
  } = useSession();
  const [signup, setSignup] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const busy = status === "transitioning";

  // Clear the password field before submitting the chosen account action.
  async function act(action: "login" | "signup" | "logout") {
    const secret = password;
    setPassword("");
    await sessionAct(action, username, secret);
  }

  // Do not mount private pages until Django confirms the session. Removing
  // this subtree also drops page-local drafts, results, and photo state.
  if (status === "checking" || status === "transitioning")
    return (
      <Container py="xl">
        <Stack>
          <Loader />
          {error && <Alert color="red">{error}</Alert>}
          {error && !busy && (
            <Button onClick={() => void refresh()}>Retry session check</Button>
          )}
        </Stack>
      </Container>
    );
  if (!user)
    return (
      <Container size={420} py="xl">
        <Paper withBorder p="xl" radius="md">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void act(signup ? "signup" : "login");
            }}
          >
            <Stack>
              <Title order={1}>
                {signup ? "Create your account" : "Sign in to your garden"}
              </Title>
              <Text c="dimmed">
                Your garden, trials, and journal stay private to your account.
              </Text>
              {error && <Alert color="red">{error}</Alert>}
              <TextInput
                label="Username"
                autoComplete="username"
                required
                maxLength={150}
                value={username}
                onChange={(event) => setUsername(event.currentTarget.value)}
              />
              <PasswordInput
                label="Password"
                autoComplete={signup ? "new-password" : "current-password"}
                required
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
              />
              {signup && (
                <Text size="sm" c="dimmed">
                  Use at least eight characters. Avoid common, entirely numeric,
                  or username-like passwords.
                </Text>
              )}
              <Button type="submit" loading={busy}>
                {signup ? "Sign up" : "Log in"}
              </Button>
              <Button
                variant="subtle"
                disabled={busy}
                onClick={() => {
                  setSignup(!signup);
                  setError("");
                  setPassword("");
                }}
              >
                {signup
                  ? "Already have an account? Log in"
                  : "Create an account"}
              </Button>
            </Stack>
          </form>
        </Paper>
      </Container>
    );

  // A new identity or session epoch must not reuse the previous private tree.
  return (
    <div key={`${user.id}:${epoch}`}>
      <Container size="lg" py="sm">
        <Group justify="space-between">
          <Text size="sm">Signed in as {user.username}</Text>
          <Button
            variant="subtle"
            loading={busy}
            onClick={() => void act("logout")}
          >
            Log out
          </Button>
        </Group>
        {error && <Alert color="red">{error}</Alert>}
      </Container>
      {children}
    </div>
  );
}
