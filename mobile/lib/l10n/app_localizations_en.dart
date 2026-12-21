// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get loginTitle => 'Login';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Password';

  @override
  String get loginButton => 'Login';

  @override
  String get googleButton => 'Continue with Google';

  @override
  String get serverAddressLabel => 'Server URL';

  @override
  String get saveButton => 'Save';

  @override
  String get serverAddressTitle => 'Server address';

  @override
  String get invalidCredentials => 'Invalid email or password';

  @override
  String get googleFailed => 'Google sign-in failed';

  @override
  String get emailTaken =>
      'This email already has an account: sign in with your password';
}
