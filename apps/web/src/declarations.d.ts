import type { DetailedHTMLProps, HTMLAttributes, RefObject, SVGProps } from 'react'

type MdElementProps<T extends HTMLElement = HTMLElement> = DetailedHTMLProps<
  HTMLAttributes<T>,
  T
> & {
  ref?: RefObject<T | null>
  disabled?: boolean
}

type MdTextFieldElement = HTMLElement & { value: string }

type MdTextFieldProps = DetailedHTMLProps<
  HTMLAttributes<MdTextFieldElement>,
  MdTextFieldElement
> & {
  ref?: RefObject<MdTextFieldElement | null>
  label?: string
  value?: string
  maxlength?: string | number
  type?: string
  placeholder?: string
  disabled?: boolean
}

declare module 'react' {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      'md-outlined-text-field': MdTextFieldProps
      'md-filled-tonal-button': MdElementProps
      'md-filled-button': MdElementProps
      'md-text-button': MdElementProps
      'md-outlined-button': MdElementProps
      'md-fab': MdElementProps
      'md-icon': MdElementProps
      'md-icon-button': MdElementProps
      'md-filled-icon-button': MdElementProps
      'md-filled-tonal-icon-button': MdElementProps
      'md-dialog': MdElementProps
      svg: { slot?: string } & SVGProps<SVGSVGElement>
    }
  }
}

export {}
