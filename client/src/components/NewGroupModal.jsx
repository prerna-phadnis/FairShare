import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { createGroup, GROUPS_KEY } from '../api/groups.js';
import { useAuth } from '../context/AuthContext.jsx';
import { CURRENCIES, DEFAULT_CURRENCY, LIMITS } from '../lib/constants.js';
import { useForm } from '../lib/useForm.js';
import { memberNameError, sameName, validateGroup } from '../lib/validation.js';
import { FormAlert } from './FormAlert.jsx';
import { FormField } from './FormField.jsx';
import { MemberChipsInput } from './MemberChipsInput.jsx';
import { Modal } from './Modal.jsx';
import { Spinner } from './Spinner.jsx';
import { useToast } from './Toasts.jsx';

const currencyNames = new Intl.DisplayNames(['en'], { type: 'currency' });

/** Create a group: name, description, currency and the other members' names (the creator is added by the API). */
export function NewGroupModal({ onClose }) {
  const { user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const form = useForm({ name: '', description: '', currency: DEFAULT_CURRENCY, members: [] }, validateGroup);
  const [draft, setDraft] = useState('');

  const mutation = useMutation({
    mutationFn: createGroup,
    onSuccess: (group) => {
      queryClient.invalidateQueries({ queryKey: GROUPS_KEY });
      toast.success(`Created ${group.name}`);
      onClose();
    },
    onError: (error) => form.showApiError(error),
  });

  const ownName = user?.name;

  /** Add names in order until one is refused; show why, and return how many were added. */
  function addMembers(names) {
    let list = form.values.members;
    let taken = 0;
    let error;
    for (const name of names) {
      if (name.trim()) {
        error = memberNameError(name, { members: list, ownName });
        if (error) break;
        list = [...list, name.trim()];
      }
      taken += 1;
    }
    if (list !== form.values.members) form.setField('members', list);
    form.setError('members', error);
    return taken;
  }

  function removeMember(name) {
    form.setField(
      'members',
      form.values.members.filter((member) => !sameName(member, name)),
    );
    form.setError('members', undefined);
  }

  function changeDraft(value, reason) {
    setDraft(value);
    // Editing the name clears the complaint about it; adding names leaves addMembers' verdict alone.
    if (reason === 'type' && form.errors.members) form.setError('members', undefined);
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (mutation.isPending) return;

    // A name still in the text box counts as added, as long as it would be accepted.
    let members = form.values.members;
    let draftError;
    if (draft.trim()) {
      draftError = memberNameError(draft, { members, ownName });
      if (!draftError) {
        members = [...members, draft.trim()];
        form.setField('members', members);
        setDraft('');
      }
    }

    const values = { ...form.values, members };
    if (!form.check(values, { members: draftError })) return;
    mutation.mutate({
      name: values.name.trim(),
      description: values.description.trim(),
      currency: values.currency,
      members,
    });
  }

  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const descriptionLength = form.values.description.trim().length;

  return (
    <Modal open onClose={close} title="New group">
      <form ref={form.formRef} className="stack" onSubmit={handleSubmit} noValidate>
        <FormAlert ref={form.alertRef} message={form.formError} />

        <FormField label="Group name" error={form.errors.name}>
          <input
            className="input"
            name="name"
            autoComplete="off"
            placeholder="e.g. Goa trip"
            value={form.values.name}
            onChange={form.handleChange}
          />
        </FormField>

        <FormField
          label="Description"
          hint={`Optional · ${descriptionLength}/${LIMITS.groupDescriptionMax} characters`}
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

        <FormField label="Currency" hint="Every amount in this group uses it" error={form.errors.currency}>
          <select className="select" name="currency" value={form.values.currency} onChange={form.handleChange}>
            {CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code} · {currencyNames.of(code)}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          label="Members"
          hint="You're added automatically. Press Enter or type a comma after each name."
          error={form.errors.members}
        >
          <MemberChipsInput
            name="members"
            members={form.values.members}
            draft={draft}
            onDraftChange={changeDraft}
            onAdd={addMembers}
            onRemove={removeMember}
            disabled={mutation.isPending}
            placeholder="e.g. Asha"
          />
        </FormField>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={close} disabled={mutation.isPending}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
            {mutation.isPending && <Spinner size="sm" label={null} />}
            {mutation.isPending ? 'Creating…' : 'Create group'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
