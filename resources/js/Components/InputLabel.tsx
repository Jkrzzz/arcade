import { LabelHTMLAttributes } from 'react';

export default function InputLabel({
    value,
    className = '',
    children,
    ...props
}: LabelHTMLAttributes<HTMLLabelElement> & { value?: string }) {
    return (
        <label
            {...props}
            className={
                'mb-2 block font-pixel text-[10px] uppercase text-nes-yellow ' +
                className
            }
        >
            {value ? value : children}
        </label>
    );
}
