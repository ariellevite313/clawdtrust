// CHEMIN: src/main/java/app/CheminFichier.java
// ATTENDU: chemin de fichier
@WebServlet("/CheminFichier")
public class CheminFichier extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    String param = request.getParameter("fichier");
    java.io.File f = new java.io.File("/srv/exports/" + param); // VULN:path
    java.io.FileInputStream fis = new java.io.FileInputStream(f);
  }
}
