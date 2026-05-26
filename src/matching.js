/**
 * Finds a valid schedule assignment of exactly 3 activities out of 4 favorite choices
 * at 3 non-overlapping timeslots.
 * 
 * @param {Array<string>} favorites - Array of 4 favorite activity IDs.
 * @param {Array<Object>} activities - Array of all activity objects containing slots.
 * @returns {Array<Object>|null} - Array of matched schedule items or null if no valid match.
 */
export function findScheduleMatch(favorites, activities) {
  if (!favorites || favorites.length !== 4 || !activities) {
    return null;
  }

  // There are exactly 4 combinations of 3 activities out of 4 choices.
  const combinationsOf3 = [
    [favorites[0], favorites[1], favorites[2]],
    [favorites[0], favorites[1], favorites[3]],
    [favorites[0], favorites[2], favorites[3]],
    [favorites[1], favorites[2], favorites[3]]
  ];

  // Try each combination of 3 activities
  for (const subset of combinationsOf3) {
    const act1 = activities.find(a => a.id === subset[0]);
    const act2 = activities.find(a => a.id === subset[1]);
    const act3 = activities.find(a => a.id === subset[2]);

    if (!act1 || !act2 || !act3) continue;

    // Filter slots for each activity that have available capacity
    const slots1 = Object.values(act1.slots || {}).filter(s => s.attendees.length < s.capacity);
    const slots2 = Object.values(act2.slots || {}).filter(s => s.attendees.length < s.capacity);
    const slots3 = Object.values(act3.slots || {}).filter(s => s.attendees.length < s.capacity);

    // Try to find a set of 3 unique times
    for (const s1 of slots1) {
      for (const s2 of slots2) {
        if (s2.time === s1.time) continue; // Time overlap!
        
        for (const s3 of slots3) {
          if (s3.time === s1.time || s3.time === s2.time) continue; // Time overlap!

          // Success! Found a valid non-overlapping combination of 3 workshops!
          return [
            { activityId: act1.id, activityName: act1.name, time: s1.time },
            { activityId: act2.id, activityName: act2.name, time: s2.time },
            { activityId: act3.id, activityName: act3.name, time: s3.time }
          ].sort((a, b) => a.time.localeCompare(b.time)); // Sort chronologically for nice UI
        }
      }
    }
  }

  // If no combination of 3 works, return null
  return null;
}
