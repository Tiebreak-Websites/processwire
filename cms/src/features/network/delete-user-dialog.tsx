import { useMutation, useQueryClient } from "@tanstack/react-query"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { deleteNetworkUser, networkUsersKey, type NetworkUser } from "@/features/network/users-api"
import { ApiError } from "@/lib/api"

/** Confirm, then delete a user for good (users have no trash, unlike pages: DeletePageDialog) */
export function DeleteUserDialog({ user, onClose }: { user: NetworkUser | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: number) => deleteNetworkUser(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: networkUsersKey })
      toast.add({ title: `${user?.name ?? "User"} deleted` })
      onClose()
    },
    onError: (error) =>
      toast.add({ title: "Couldn't delete the user", description: error instanceof ApiError ? error.message : "Try again.", type: "error" }),
  })
  return (
    <AlertDialog open={!!user} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {user?.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            This can't be undone. The content they made stays. To only keep them out, turn off Active instead.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={remove.isPending} onClick={() => user && remove.mutate(user.id)}>
            {remove.isPending && <Spinner data-icon="inline-start" />}
            Delete user
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
