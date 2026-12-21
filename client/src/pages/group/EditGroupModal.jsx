import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateGroup, updateGroup } from '../../api/groups.js';
import { FormAlert } from '../../components/FormAlert.jsx';
import { FormField } from '../../components/FormField.jsx';
import { Modal } from '../../components/Modal.jsx';
import { Spinner } from '../../components/Spinner.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { LIMITS } from '../../lib/constants.js';
import { useForm } from '../../lib/useForm.js';
import { validateGroupDetails } from '../../lib/validation.js';

const currencyNames = new Intl.DisplayNames(['en'], { type: 'currency' });

/** Rename a group or change its description. The currency is fixed once a group exists. */
export function EditGroupModal({ group, onClose }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm({ name: group.name, description: group.description ?? '' }, validateGroupDetails);

  const mutation = useMutation({
    mutationFn: (changes) => updateGroup(group.id, changes),
    onSuccess: (updated) => {
      invalidateGroup(queryClient, group.id);
      toast.success(`Saved changes to ${updated.name}`);
      onClose();
    },
    onError: (error) => form.showApiError(error),
  });

  function handleSubmit(event) {
    event.preventDefault();
    if (mutation.isPending || !form.check()) return;
    mutation.mutate({ name: form.values.name.trim(), description: form.values.description.trim() });
  }

  const close = () => {
    if (!mutation.isPending) onClose();
  };

  return (
    <Modal open onClose={close} title="Edit group">
      <form ref={form.formRef} className="stack" onSubmit={handleSubmit} noValidate>
        <FormAlert ref={form.alertRef} message={form.formError} />

        <FormField label="Group name" error={form.errors.name}>
          <input className="input" name="name" autoComplete="off" value={form.values.name} onChange={form.handleChange} />
        </FormField>

        <FormField
          label="Description"
          hint={`Optional · ${form.values.description.trim().length}/${LIMITS.groupDescriptionMax} characters`}
          error={form.errors.description}
        >
          <textarea
            className="textarea"
            name="description"
            rows={2}
            value={form.values.description}
            onChange={form.handleChange}
          />
        </FormField>

        <p className="muted edit-group-currency">
          Currency: {group.currency} · {currencyNames.of(group.currency)}. It can't be changed, because every amount in
          the group is recorded in it.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={close} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
            {mutation.isPending && <Spinner size="sm" label={null} />}
            {mutation.isPending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
