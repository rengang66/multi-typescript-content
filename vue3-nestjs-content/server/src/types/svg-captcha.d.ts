/**
 * svg-captcha 缺少官方类型声明，此处补充最小可用声明。
 */
declare module 'svg-captcha' {
  export interface CaptchaOptions {
    size?: number;
    noise?: number;
    color?: boolean;
    background?: string;
    width?: number;
    height?: number;
    fontSize?: number;
    charPreset?: string;
    mathMin?: number;
    mathMax?: number;
    mathOperator?: '+' | '-' | '*' | '=';
  }

  export interface CaptchaObj {
    /** SVG 文本 */
    data: string;
    /** 验证码文本 */
    text: string;
  }

  export function create(options?: CaptchaOptions): CaptchaObj;
  export function createMathExpr(options?: CaptchaOptions): CaptchaObj;
  export function loadFont(fontPath: string): void;
}
