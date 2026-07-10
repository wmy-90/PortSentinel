import { MOCK_DISRUPTIONS as RAW } from '../../api/_lib/mockDisruptions';
import type { Disruption } from '../domain/types';

// The canonical fixture lives in api/_lib so the agents endpoint's
// get_disruptions tool returns exactly the events the UI shows. The shapes
// are structurally identical; this module just brands them as Disruption.
export const MOCK_DISRUPTIONS: Disruption[] = RAW;
