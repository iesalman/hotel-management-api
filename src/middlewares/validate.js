import ApiError from "../utils/apiError.js";

export const validate = (schema, source = "body") => {
  return (req, res, next) => {
    const dataToValidate = req[source];
    const { error, value } = schema.validate(dataToValidate, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join("."),
        message: d.message.replace(/['"]/g, ""),
      }));
      return next(new ApiError(400, "Validation failed", details));
    }

    if (source === "body") {
      req.body = value;
    } else if (source === "query" || source === "params") {
      // In Express 5, req.query is a getter. Clear and mutate keys in-place.
      try {
        for (const key of Object.keys(req[source])) {
          delete req[source][key];
        }
        Object.assign(req[source], value);
      } catch {
        // If not configurable, assign to validatedQuery
        req[`validated${source.charAt(0).toUpperCase() + source.slice(1)}`] = value;
      }
    }

    next();
  };
};

