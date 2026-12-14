import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button, Chip, Input } from '@/components/ui';

describe('ui components', () => {
  it('Button calls onPress and is announced as a button', async () => {
    const onPress = jest.fn();
    await render(<Button title="Submit for review" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Submit for review' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('Button does not fire while loading', async () => {
    const onPress = jest.fn();
    await render(<Button title="Save" onPress={onPress} loading />);
    fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button').props.accessibilityState).toMatchObject({ busy: true, disabled: true });
  });

  it('Input exposes its label to screen readers and reports changes', async () => {
    const onChangeText = jest.fn();
    await render(<Input label="Phone" value="" onChangeText={onChangeText} />);
    fireEvent.changeText(screen.getByLabelText('Phone'), '012 345 678');
    expect(onChangeText).toHaveBeenCalledWith('012 345 678');
  });

  it('Chip reports its selected state', async () => {
    await render(<Chip label="Recyclers" active onPress={() => {}} />);
    expect(screen.getByRole('button', { name: 'Recyclers' }).props.accessibilityState).toMatchObject({ selected: true });
  });
});
