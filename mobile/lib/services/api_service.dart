import 'dart:convert';
import 'package:http/http.dart' as http;
import 'storage_service.dart';

class ApiService {
  Future<String> _baseUrl() async {
    final url = await StorageService().getServerUrl();
    return url ?? '';
  }

  Future<String> login(String email, String password) async {
    final base = await _baseUrl();
    final response = await http.post(
      Uri.parse('$base/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );
    if (response.statusCode == 200 || response.statusCode == 201) {
      final data = jsonDecode(response.body);
      return data['accessToken'] as String;
    }
    throw Exception('Login failed: ${response.statusCode}');
  }
}
