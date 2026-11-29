/** A recurring task the user wants to complete every day (e.g. "Drink 2L water"). */
export type Task = {
  id: string;
  title: string;
};

/** POST /tasks body. The server trims the title; 1–200 characters. */
export type CreateTaskInput = {
  title: string;
};
