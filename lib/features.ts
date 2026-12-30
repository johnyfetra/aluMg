// Fonctions en préparation : actives en local et en développement, cachées en production tant que NEXT_PUBLIC_FEATURE_IMPORT n'est pas à 1.
export const IMPORT_ENABLED = process.env.NEXT_PUBLIC_FEATURE_IMPORT === "1" || process.env.NODE_ENV !== "production";
