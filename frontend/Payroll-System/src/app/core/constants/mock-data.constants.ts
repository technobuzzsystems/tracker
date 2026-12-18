import { User } from '../models/user.model';

export const MockDataConstants = {
  MOCK_TOKEN: 'mock-jwt-token-12345',
  MOCK_USER: {
    id: '1',
    name: 'John Doe',
    email: 'john@example.com'
  } as User
};
