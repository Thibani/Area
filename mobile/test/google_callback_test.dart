import 'package:flutter_test/flutter_test.dart';
import 'package:area_mobile/services/api_service.dart';

void main() {
  test('reads the token from the deep link', () {
    expect(
      tokenFromCallback('eu.epitech.area://auth/callback#token=abc.def'),
      'abc.def',
    );
  });

  test('turns the server error into a GoogleLoginError', () {
    expect(
      () => tokenFromCallback('eu.epitech.area://auth/callback#error=email_taken'),
      throwsA(isA<GoogleLoginError>().having((e) => e.code, 'code', 'email_taken')),
    );
  });

  test('a deep link with nothing in it is a failure', () {
    expect(
      () => tokenFromCallback('eu.epitech.area://auth/callback'),
      throwsA(isA<GoogleLoginError>().having((e) => e.code, 'code', 'google_failed')),
    );
  });
}
