/** A singleton payload with an exact, standards-defined property name. */
export type OneRosterV1p2SingletonPayload<TEntity, TProperty extends string> = {
  readonly [Property in TProperty]: TEntity;
};

/** A collection payload with an exact, standards-defined property name. */
export type OneRosterV1p2CollectionPayload<TEntity, TProperty extends string> = {
  readonly [Property in TProperty]: ReadonlyArray<TEntity>;
};

/** A field-aware projection of a known OneRoster entity. */
export type OneRosterV1p2Projected<TEntity, TField extends keyof TEntity> = Pick<TEntity, TField>;
