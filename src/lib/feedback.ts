/** The course feedback form (the same three questions as on tertiarycourses.com.sg). */
export const FEEDBACK_QUESTIONS = [
  { key: "objectives", short: "Learning objectives", text: "Overall, how would you rate the course meeting the learning objectives?" },
  { key: "trainer", short: "Teacher's knowledge", text: "Overall, how would you rate the teacher's knowledge in this subject matter?" },
  { key: "environment", short: "Training environment", text: "Overall, how would you rate the training environment?" },
] as const;

export const RATING_LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
