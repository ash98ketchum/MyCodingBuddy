import React from 'react';
import { Badge } from '@/components/ui';

/** `rated` comes from the server: a contest is unrated if its problems were public before the start. */
const RatedBadge: React.FC<{ rated: boolean }> = ({ rated }) =>
  rated ? (
    <Badge className="bg-accent/10 text-accent-800">Rated</Badge>
  ) : (
    <Badge className="bg-gray-100 text-gray-700">Unrated</Badge>
  );

export default RatedBadge;
