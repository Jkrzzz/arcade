import { useTrans } from '@/lib/i18n';
import InputError from '@/Components/InputError';
import InputLabel from '@/Components/InputLabel';
import PrimaryButton from '@/Components/PrimaryButton';
import TextInput from '@/Components/TextInput';
import { Link } from '@inertiajs/react';
import { FormEventHandler } from 'react';

/**
 * Name field shared by the Create and Edit category pages.
 */
export default function CategoryForm({
    name,
    onNameChange,
    error,
    processing,
    onSubmit,
    submitLabel,
}: {
    name: string;
    onNameChange: (value: string) => void;
    error?: string;
    processing: boolean;
    onSubmit: FormEventHandler;
    submitLabel: string;
}) {
    const { t } = useTrans();
    return (
        <form onSubmit={onSubmit} className="pixel-box max-w-lg space-y-6 p-6">
            <div>
                <InputLabel htmlFor="name" value={t('Name')} />
                <TextInput
                    id="name"
                    value={name}
                    maxLength={40}
                    required
                    isFocused
                    placeholder={t('e.g. Puzzle')}
                    onChange={(e) => onNameChange(e.target.value)}
                />
                <InputError message={error} className="mt-2" />
            </div>

            <div className="flex items-center gap-3">
                <PrimaryButton disabled={processing}>{submitLabel}</PrimaryButton>
                <Link href={route('admin.categories.index')} className="btn-ghost">
                    {t('Cancel')}
                </Link>
            </div>
        </form>
    );
}
