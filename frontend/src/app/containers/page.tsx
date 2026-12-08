"use client";

/** Provide the container catalog route and its create/edit workflow. */


import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@mantine/core";

import {
  createContainer,
  editContainer,
  type GardenContainer,
  listContainers,
} from "@/graphql/containers";
import { AppNavigation } from "@/components/AppNavigation";

import { ContainerFormModal } from "./ContainerFormModal";

/** Distinguish a closed catalog dialog from creation and editing with a selected record. */
type ModalState =
  { mode: "create" } | { mode: "edit"; container: GardenContainer } | null;

type Status = "loading" | "ready" | "error";

/** List containers and coordinate create/edit dialogs with saved results and retryable failures. */
export default function ContainersPage() {
  const [containers, setContainers] = useState<GardenContainer[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [modalState, setModalState] = useState<ModalState>(null);
  const [saveError, setSaveError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;

    /** Fetch the container list and expose loading or retryable failure state. */
    async function loadContainers() {
      setStatus("loading");

      try {
        const data = await listContainers();

        if (isMounted) {
          setContainers(data);
          setStatus("ready");
        }
      } catch {
        if (isMounted) {
          setStatus("error");
        }
      }
    }

    loadContainers();

    return () => {
      isMounted = false;
    };
  }, []);

  /** Restart container loading after a failed request. */
  async function retryLoadContainers() {
    setStatus("loading");

    try {
      const data = await listContainers();

      setContainers(data);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  /** Clear the previous save failure and open a fresh creation form. */
  function openCreateModal() {
    setSaveError(false);
    setModalState({ mode: "create" });
  }

  /** Close the catalog dialog only when no save is pending. */
  function closeModal() {
    if (!isSaving) {
      setModalState(null);
      setSaveError(false);
    }
  }

  /** Open a fresh editing form populated from the selected catalog record. */
  function openEditModal(container: GardenContainer) {
    setSaveError(false);
    setModalState({ mode: "edit", container });
  }

  /** Create or update the catalog record and reconcile the saved result while preserving retryable failures. */
  async function handleSave(name: string) {
    if (!modalState) {
      return;
    }

    setIsSaving(true);
    setSaveError(false);

    try {
      if (modalState.mode === "edit") {
        const updated = await editContainer(modalState.container.id, name);

        setContainers((currentContainers) =>
          currentContainers.map((container) =>
            container.id === updated.id ? updated : container,
          ),
        );
      } else {
        const created = await createContainer(name);

        setContainers((currentContainers) => [...currentContainers, created]);
      }

      setModalState(null);
    } catch {
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Container py="xl">
      <Stack gap="lg">
        <AppNavigation />

        <Group justify="space-between" align="flex-start">
          <div>
            <Title>Containers</Title>
            <Text c="dimmed" mt="xs">
              Track the pots and places where Growing Trials happen.
            </Text>
          </div>

          <Button onClick={openCreateModal}>Add Container</Button>
        </Group>

        {status === "loading" ? (
          <Group gap="sm">
            <Loader size="sm" />
            <Text>Loading Containers...</Text>
          </Group>
        ) : null}

        {status === "error" ? (
          <Alert color="red" title="Containers could not be loaded.">
            <Stack align="flex-start" gap="sm">
              <Text>Check that the local Gardening App API is running.</Text>
              <Button onClick={retryLoadContainers} size="xs" variant="light">
                Try again
              </Button>
            </Stack>
          </Alert>
        ) : null}

        {status === "ready" && containers.length === 0 ? (
          <Card withBorder radius="md">
            <Stack gap="xs">
              <Title order={2}>No Containers yet</Title>
              <Text c="dimmed">
                Add your first pot or growing place to get started.
              </Text>
            </Stack>
          </Card>
        ) : null}

        {status === "ready" && containers.length > 0 ? (
          <Stack gap="sm">
            {containers.map((container) => (
              <Card key={container.id} withBorder radius="md">
                <Group justify="space-between">
                  <Title order={3}>{container.name}</Title>
                  <Button
                    aria-label={`Edit ${container.name}`}
                    onClick={() => openEditModal(container)}
                    variant="subtle"
                  >
                    Edit
                  </Button>
                </Group>
              </Card>
            ))}
          </Stack>
        ) : null}
      </Stack>

      {modalState ? (
        <ContainerFormModal
          error={saveError}
          initialName={
            modalState.mode === "edit" ? modalState.container.name : undefined
          }
          isSaving={isSaving}
          mode={modalState.mode}
          onClose={closeModal}
          onSubmit={handleSave}
          opened
        />
      ) : null}
    </Container>
  );
}
