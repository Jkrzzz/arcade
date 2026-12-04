import { InputHTMLAttributes } from 'react';

export default function Checkbox({
    className = '',
    ...props
}: InputHTMLAttributes<HTMLInputElement>) {
    return (
        <input
            {...props}
            type="checkbox"
            className={
                'h-5 w-5 rounded-none border-2 border-nes-line bg-nes-bg text-nes-green focus:ring-nes-yellow focus:ring-offset-nes-bg ' +
                className
            }
        />
    );
}
