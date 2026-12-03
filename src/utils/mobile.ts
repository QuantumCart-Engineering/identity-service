export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const normalizeMobile = (value: string): string => {
    const trimmed = value.trim();
    const cleaned = trimmed.replace(/[\s\-()]/g, "");

    if (cleaned.startsWith("+91")) {
        return cleaned.slice(3);
    }

    if (cleaned.startsWith("91") && cleaned.length === 12) {
        return cleaned.slice(2);
    }

    return cleaned;
};
